import { recordFailure } from "../audit-logs/monitoring";
import { LEGACY_PROJECT_ID } from "../../lib/project";
import { randomBytes } from "node:crypto";
import { and, asc, desc, eq, inArray, isNull, ne, sql, type SQL } from "drizzle-orm";
import { getDatabase } from "../../db";
import {
  agentSteps,
  approvalRequests,
  auditLogs,
  incidents,
  runbooks,
  services,
  statusUpdates,
} from "../../db/schema";
import { sendEscalationAlertEmail } from "../../integrations/email";
import { needsPricingProbe, recoveryReadiness, requiresPricingCheck } from "../../lib/recovery-readiness";
import { fetchPricingCheck, fetchSandboxPullRequestStatus } from "../../integrations/github";
import { probePricing, probeSandboxHealth } from "../../integrations/recovery-probe";
import { computeIncidentSla } from "../../lib/sla";
import type {
  ApprovalExternalRefs,
  EscalationSource,
  IncidentPostmortem,
  IncidentRecoveryCheck,
  ServiceHealthStatus,
  IncidentSeverity,
  IncidentSlaInfo,
  IncidentSource,
  IncidentStatus,
  UserRole,
} from "../../types/incident";
import { suggestPublicationHealth } from "../services/service";
import { createAuditLog } from "../audit-logs/service";

export type SimulationScenario = "checkout_pool" | "notification_retry";

export interface IncidentListFilter {
  projectId: string;
  status?: IncidentStatus;
  severity?: IncidentSeverity;
}

export interface CreateIncidentReportInput {
  projectId: string;
  source: IncidentSource;
  serviceSlug?: string;
  title: string;
  description: string;
  stackTrace?: string;
  affectedRequests?: number;
}

export interface ResolveIncidentInput {
  incidentId: string;
  saveAsRunbook?: boolean;
  runbookTitle?: string;
  preventionNotes?: string;
  confirmUnverified?: boolean;
  overrideReason?: string;
  actor: VerifyRecoveryInput["actor"];
}

export interface VerifyRecoveryInput {
  incidentId: string;
  actor: { projectId: string; id: string; role: UserRole };
}

export interface EscalateIncidentInput {
  incidentId: string;
  reason: string;
  actor: {
    projectId: string;
    id: string;
    role: UserRole;
  };
}

export interface AlertEmailStatus {
  sent: boolean;
  emailId?: string;
  error?: string;
}

const SIMULATION_SCENARIOS: Record<
  SimulationScenario,
  {
    baseCode: string;
    serviceSlug: string;
    title: string;
    description: string;
    severity: IncidentSeverity;
    affectedRequests: number;
    stackTrace: string;
    commitSha: string;
  }
> = {
  checkout_pool: {
    baseCode: "TR-0814-CHK",
    serviceSlug: "checkout-api",
    title: "Lonjakan HTTP 500 pada checkout-api: Pool.acquire() timeout",
    description:
      "Terdeteksi lonjakan HTTP 500 dengan 42 request gagal pada endpoint /api/checkout pasca deploy dpl_771 yang menaikkan worker concurrency 3x pada payments-worker sementara poolLimit db-primary masih 12.",
    severity: "P0",
    affectedRequests: 42,
    stackTrace:
      "TimeoutError: Pool.acquire() timed out after 2500ms (active=12/12, waiting=42)\n    at Pool.acquire (src/db/pool.ts:47:15)\n    at handleCheckoutRequest (src/checkout.ts:37:18)",
    commitSha: "dpl_771",
  },
  notification_retry: {
    baseCode: "TR-0820-NTF",
    serviceSlug: "notification-service",
    title: "Retry storm dan keterlambatan antrean email di notification-service",
    description:
      "Antrean pengiriman notifikasi /api/notify mengalami lonjakan percobaan ulang beruntun setelah relay SMTP mengalami timeout sementara.",
    severity: "P2",
    affectedRequests: 128,
    stackTrace:
      "TimeoutError: SMTP relay handshake timed out after 5000ms\n    at dispatchToRelay (src/services/notification.ts:21:9)\n    at sendReceiptEmail (src/services/notification.ts:29:13)",
    commitSha: "3b8e7d0",
  },
};

function attachSla<
  T extends {
    severity: IncidentSeverity;
    createdAt: Date;
    status: IncidentStatus;
    mitigatedAt?: Date | null;
    resolvedAt?: Date | null;
  },
>(row: T, now = new Date()): T & { sla: IncidentSlaInfo } {
  return {
    ...row,
    sla: computeIncidentSla({
      severity: row.severity,
      createdAt: row.createdAt,
      status: row.status,
      mitigatedAt: row.mitigatedAt,
      resolvedAt: row.resolvedAt,
      now,
    }),
  };
}

export async function generateUniqueIncidentCode(baseCode: string): Promise<string> {
  const { db } = getDatabase();
  const [existing] = await db
    .select({ id: incidents.id })
    .from(incidents)
    .where(eq(incidents.code, baseCode))
    .limit(1);

  if (!existing) {
    return baseCode;
  }

  const suffix = randomBytes(2).toString("hex").toUpperCase();
  return `${baseCode}-${suffix}`;
}

export async function listIncidents(filter: IncidentListFilter) {
  const { db } = getDatabase();
  const conditions: SQL[] = [eq(incidents.projectId, filter.projectId)];

  if (filter.status) {
    conditions.push(eq(incidents.status, filter.status));
  }
  if (filter.severity) {
    conditions.push(eq(incidents.severity, filter.severity));
  }

  const activeEscalatedPriority = sql<number>`CASE WHEN ${incidents.escalatedAt} IS NOT NULL AND ${incidents.status} IN ('OPEN', 'INVESTIGATING', 'WAITING_APPROVAL') THEN 1 ELSE 0 END`;

  const baseQuery = db
    .select({
      id: incidents.id,
      code: incidents.code,
      source: incidents.source,
      title: incidents.title,
      description: incidents.description,
      serviceId: incidents.serviceId,
      status: incidents.status,
      severity: incidents.severity,
      commitSha: incidents.commitSha,
      confidence: incidents.confidence,
      affectedRequests: incidents.affectedRequests,
      escalatedAt: incidents.escalatedAt,
      escalationReason: incidents.escalationReason,
      escalationSource: incidents.escalationSource,
      createdAt: incidents.createdAt,
      mitigatedAt: incidents.mitigatedAt,
      resolvedAt: incidents.resolvedAt,
      updatedAt: incidents.updatedAt,
      service: {
        id: services.id,
        slug: services.slug,
        name: services.name,
        criticality: services.criticality,
        healthStatus: services.healthStatus,
      },
    })
    .from(incidents)
    .leftJoin(services, eq(incidents.serviceId, services.id));

  const rows = await baseQuery.where(and(...conditions))
    .orderBy(desc(activeEscalatedPriority), desc(incidents.createdAt));

  const now = new Date();
  return rows.map((row) =>
    attachSla(
      {
        ...row,
        service: row.service?.id ? row.service : null,
      },
      now,
    ),
  );
}

export async function getIncidentDetail(id: string, projectId: string) {
  const { db } = getDatabase();

  const [incidentRow] = await db
    .select({
      incident: incidents,
      service: services,
    })
    .from(incidents)
    .leftJoin(services, eq(incidents.serviceId, services.id))
    .where(and(eq(incidents.id, id), eq(incidents.projectId, projectId)))
    .limit(1);

  if (!incidentRow) {
    return null;
  }

  const [steps, approvals] = await Promise.all([
    db
      .select()
      .from(agentSteps)
      .where(eq(agentSteps.incidentId, id))
      .orderBy(asc(agentSteps.stepOrder), asc(agentSteps.createdAt)),
    db
      .select()
      .from(approvalRequests)
      .where(eq(approvalRequests.incidentId, id))
      .orderBy(desc(approvalRequests.createdAt)),
  ]);

  return attachSla({
    ...incidentRow.incident,
    hasManagedIntegrations: projectId === LEGACY_PROJECT_ID,
    service: incidentRow.service ?? null,
    suggestedHealth: incidentRow.service
      ? suggestPublicationHealth(incidentRow.incident.severity, incidentRow.service.healthStatus)
      : null,
    agentSteps: steps,
    approvalRequests: approvals,
  });
}

export async function findIncidentSummaryById(id: string, projectId: string) {
  const { db } = getDatabase();
  const [row] = await db
    .select({
      id: incidents.id,
      code: incidents.code,
      status: incidents.status,
      serviceId: incidents.serviceId,
      title: incidents.title,
    })
    .from(incidents)
    .where(and(eq(incidents.id, id), eq(incidents.projectId, projectId)))
    .limit(1);

  return row ?? null;
}

export async function createSimulatedIncident(scenario: SimulationScenario) {
  const { db } = getDatabase();
  const preset = SIMULATION_SCENARIOS[scenario];

  const code = await generateUniqueIncidentCode(preset.baseCode);
  return db.transaction(async (tx) => {
    const [serviceRow] = await tx
      .select()
      .from(services)
      .where(and(eq(services.slug, preset.serviceSlug), eq(services.projectId, LEGACY_PROJECT_ID)))
      .for("share");
    if (serviceRow?.archivedAt) return null;

    const now = new Date();

    const [created] = await tx
      .insert(incidents)
      .values({
        code,
        source: "SIMULATION",
        title: preset.title,
        description: preset.description,
        serviceId: serviceRow?.id ?? null,
        status: "OPEN",
        severity: serviceRow?.criticality ?? preset.severity,
        stackTrace: preset.stackTrace,
        commitSha: preset.commitSha,
        affectedRequests: preset.affectedRequests,
        createdAt: now,
        updatedAt: now,
      })
      .returning();

    return attachSla(created, now);
  });
}

export async function createReportedIncident(input: CreateIncidentReportInput) {
  const { db } = getDatabase();
  const normalizedSlug = input.serviceSlug?.trim().toLowerCase();

  if (input.serviceSlug === undefined) return insertReport(db, input, undefined);
  if (!normalizedSlug) return null;
  return db.transaction(async (tx) => {
    const [serviceRow] = await tx.select().from(services).where(and(
      eq(services.slug, normalizedSlug), eq(services.projectId, input.projectId), isNull(services.archivedAt),
    )).for("share");
    return serviceRow ? insertReport(tx, input, serviceRow) : null;
  });
}

type ReportDb = Pick<ReturnType<typeof getDatabase>["db"], "insert">;

export async function insertReport(
  db: ReportDb, input: CreateIncidentReportInput,
  serviceRow: typeof services.$inferSelect | undefined,
) {
  const normalizedSlug = serviceRow?.slug;
  const prefix = normalizedSlug
    ? normalizedSlug.replace(/[^a-z0-9]/gi, "").slice(0, 3).toUpperCase() || "INC"
    : "INC";
  for (let attempt = 0; attempt < 4; attempt++) {
    const digits = String(1000 + (randomBytes(2).readUInt16BE(0) % 9000));
    const suffix = attempt ? "-" + randomBytes(4).toString("hex").toUpperCase() : "";
    const now = new Date();
    const [created] = await db.insert(incidents).values({
      code: `TR-${digits}-${prefix}${suffix}`,
      projectId: input.projectId,
      source: input.source,
      title: input.title.trim(),
      description: input.description.trim(),
      serviceId: serviceRow?.id ?? null,
      status: "OPEN",
      severity: serviceRow?.criticality ?? "P2",
      stackTrace: input.stackTrace?.trim() || null,
      affectedRequests: input.affectedRequests ?? null,
      createdAt: now,
      updatedAt: now,
    }).onConflictDoNothing({ target: incidents.code }).returning();
    if (created) return attachSla(created, now);
  }
  throw new Error("Gagal membuat kode insiden unik.");
}

export async function escalateIncident(input: EscalateIncidentInput) {
  const { db } = getDatabase();

  const [existing] = await db
    .select()
    .from(incidents)
    .where(and(eq(incidents.id, input.incidentId), eq(incidents.projectId, input.actor.projectId)))
    .limit(1);

  if (!existing) {
    return { ok: false as const, statusCode: 404 as const, error: "Insiden tidak ditemukan." };
  }

  if (existing.escalatedAt !== null) {
    return {
      ok: false as const,
      statusCode: 409 as const,
      error: "Insiden sudah dieskalasi sebelumnya.",
    };
  }

  if (existing.status !== "OPEN" && existing.status !== "WAITING_APPROVAL") {
    return {
      ok: false as const,
      statusCode: 409 as const,
      error: `Insiden hanya dapat dieskalasi pada status OPEN atau WAITING_APPROVAL (status saat ini: ${existing.status}).`,
    };
  }

  const now = new Date();
  const currentSla = computeIncidentSla({
    severity: existing.severity,
    createdAt: existing.createdAt,
    status: existing.status,
    mitigatedAt: existing.mitigatedAt,
    resolvedAt: existing.resolvedAt,
    now,
  });

  const escalationSource: EscalationSource = currentSla.isBreached
    ? "SLA_BREACH"
    : "MANUAL_ESCALATION";
  const trimmedReason = input.reason.trim();

  // Conditional update atomik agar klik ganda tidak memicu email eskalasi ganda.
  const [updated] = await db
    .update(incidents)
    .set({
      escalatedAt: now,
      escalationReason: trimmedReason,
      escalationSource,
      updatedAt: now,
    })
    .where(
      and(
        eq(incidents.id, existing.id),
        isNull(incidents.escalatedAt),
        inArray(incidents.status, ["OPEN", "WAITING_APPROVAL"]),
      ),
    )
    .returning();

  if (!updated) {
    return {
      ok: false as const,
      statusCode: 409 as const,
      error: "Insiden sudah dieskalasi sebelumnya.",
    };
  }

  let alertEmail: AlertEmailStatus;
  if (input.actor.projectId !== LEGACY_PROJECT_ID) {
    alertEmail = { sent: false, error: "Email eskalasi belum diatur untuk project ini." };
  } else {
    try {
      const sent = await sendEscalationAlertEmail({
        incidentCode: updated.code,
        severity: updated.severity,
        title: updated.title,
        source: escalationSource,
        reason: trimmedReason,
      });
      alertEmail = { sent: true, emailId: sent.emailId };
    } catch (err) {
      await recordFailure({ channel: "email", reason: "escalation",
        projectId: input.actor.projectId, incidentId: updated.id });
      alertEmail = {
        sent: false,
        error: err instanceof Error ? err.message : "Gagal mengirim email peringatan eskalasi.",
      };
    }
  }

  await createAuditLog({
    projectId: input.actor.projectId,
    actorId: input.actor.id,
    actorRole: input.actor.role,
    incidentId: updated.id,
    action: "INCIDENT_ESCALATED",
    metadata: {
      incidentCode: updated.code,
      escalationSource,
      escalationReason: trimmedReason,
      slaBreached: currentSla.isBreached,
      alertEmailSent: alertEmail.sent,
      alertEmailId: alertEmail.emailId ?? null,
      alertEmailError: alertEmail.error ?? null,
    },
  });

  return {
    ok: true as const,
    item: attachSla(updated, now),
    alertEmail,
  };
}

const recoveryApprovalFields = {
  externalRefs: approvalRequests.externalRefs,
  prDraft: approvalRequests.prDraft,
};

async function readLivePricingCheck(refs: ApprovalExternalRefs | null) {
  if (!refs?.githubPrNumber || !refs.githubPrBranch) return null;
  try {
    return await fetchPricingCheck(refs.githubPrNumber, refs.githubPrBranch);
  } catch {
    // Missing GitHub evidence must never turn a healthy probe into verified recovery.
    return null;
  }
}

export async function verifyIncidentRecovery(input: VerifyRecoveryInput) {
  const { db } = getDatabase();
  const [incident] = await db.select().from(incidents)
    .where(and(eq(incidents.id, input.incidentId), eq(incidents.projectId, input.actor.projectId))).limit(1);

  if (!incident) {
    return { ok: false as const, statusCode: 404 as const, error: "Incident not found." };
  }
  if (incident.status !== "MITIGATED") {
    return { ok: false as const, statusCode: 409 as const, error: "Recovery checks require a mitigated incident." };
  }

  const [latestApproval] = await db.select(recoveryApprovalFields)
    .from(approvalRequests)
    .where(and(
      eq(approvalRequests.incidentId, incident.id),
      eq(approvalRequests.status, "EXECUTED"),
    ))
    .orderBy(desc(approvalRequests.createdAt), desc(approvalRequests.id))
    .limit(1);
  const refs = latestApproval?.externalRefs ?? null;
  const needsCi = requiresPricingCheck(latestApproval);
  const needsPricing = needsPricingProbe(latestApproval, incident.stackTrace);
  const [probe, fetchedPr, ci, functionalPricing] = await Promise.all([
    probeSandboxHealth(),
    refs?.githubPrNumber ? fetchSandboxPullRequestStatus(refs.githubPrNumber) : null,
    needsCi ? readLivePricingCheck(refs) : null,
    needsPricing ? probePricing() : null,
  ]);
  const prStatus = fetchedPr && (!refs?.githubPrUrl || fetchedPr.prUrl === refs.githubPrUrl)
    ? fetchedPr
    : null;
  const recoveryCheck: IncidentRecoveryCheck = {
    ...probe,
    ...(functionalPricing && { functionalPricing }),
    summary: refs?.githubPrNumber && !prStatus
      ? `${probe.summary} Pull request status could not be verified.`
      : probe.summary,
    prStatus,
    ...(needsCi && { pricingCheck: ci && ci.headSha === prStatus?.headSha ? ci : null }),
  };

  const updated = await db.transaction(async (tx) => {
    const [row] = await tx.update(incidents)
      .set({ recoveryCheck, updatedAt: new Date() })
      .where(and(eq(incidents.id, incident.id), eq(incidents.status, "MITIGATED"),
        incident.recoveryCheck ? eq(incidents.recoveryCheck, incident.recoveryCheck) : isNull(incidents.recoveryCheck)))
      .returning();
    if (!row) return null;

    await tx.insert(auditLogs).values({
      projectId: incident.projectId,
      actorId: input.actor.id,
      actorRole: input.actor.role,
      incidentId: incident.id,
      action: "INCIDENT_RECOVERY_VERIFIED",
      metadata: { incidentCode: incident.code, recoveryCheck },
    });
    return row;
  });

  if (!updated) {
    return { ok: false as const, statusCode: 409 as const, error: "Incident status changed during the recovery check." };
  }

  return { ok: true as const, item: attachSla(updated), recoveryCheck };
}

function buildPostmortem(
  incident: typeof incidents.$inferSelect,
  serviceName: string | null,
  refs: ApprovalExternalRefs | null,
  now: Date,
  overrideReason: string | null,
  preventionNotes?: string,
): IncidentPostmortem {
  const recovery = incident.recoveryCheck;
  const pr = recovery?.prStatus;
  const ci = recovery?.pricingCheck;
  const evidence: string[] = [];

  if (recovery) {
    evidence.push(
      `GET ${recovery.targetPath}: ${recovery.passedSamples}/${recovery.totalSamples} sampel lulus.`,
      `HTTP terakhir: ${recovery.httpStatus ?? "tidak ada respons"}; latensi rata-rata: ${recovery.avgLatencyMs === null ? "tidak tersedia" : `${recovery.avgLatencyMs} ms`}.`,
      `Diperiksa pada ${recovery.checkedAt}.`,
    );
    if (recovery.error) evidence.push(`Kegagalan probe: ${recovery.error}`);
  } else {
    evidence.push("Belum ada hasil pemeriksaan pemulihan.");
  }
  if (pr) {
    evidence.push(`PR #${pr.prNumber}: ${pr.state}, ${pr.draft ? "draft" : "non-draft"}, ${pr.merged ? "merged" : "belum merged"}; diperiksa ${pr.checkedAt}.`);
  } else if (refs?.githubPrNumber) {
    evidence.push(`Status PR #${refs.githubPrNumber} belum berhasil diverifikasi.`);
  } else {
    evidence.push("Tidak ada PR yang terkait dengan persetujuan terakhir.");
  }
  const pricing = recovery?.functionalPricing;
  if (pricing) {
    evidence.push(`GET ${pricing.targetPath} · ${pricing.status} · ${pricing.checkedAt}`);
    if (pricing.error) evidence.push(pricing.error);
    for (const item of pricing.cases) {
      evidence.push(`Subtotal 100000, diskon ${item.discount}, ekspektasi ${item.expected}, aktual ${item.actual ?? item.error}.`);
    }
  }
  if (ci) evidence.push(`Checkout Pricing CI (${ci.headSha.slice(0, 8)}): ${ci.conclusion ?? ci.status} ${ci.runUrl ?? ""}`.trim());
  if (ci === null) evidence.push("Hasil CI Checkout Pricing belum terverifikasi.");
  if (overrideReason) evidence.push(`Alasan penutupan manual: ${overrideReason}`);
  evidence.push(!overrideReason
    ? "Probe kesehatan lulus; hasil ini terbatas pada endpoint health yang diperiksa."
    : "Insiden ditutup dengan konfirmasi manual Tech Lead meskipun verifikasi pemulihan belum lengkap.");

  const mitigationAndFix = [
    `Mitigasi yang diusulkan: ${incident.immediateMitigation ?? "Belum tercatat."}`,
    `Perbaikan permanen yang diusulkan: ${incident.proposedPatch ?? "Belum tercatat."}`,
    ...(refs?.githubPrUrl ? [`Draft PR/perbaikan: ${refs.githubPrUrl}`] : []),
    ...(refs?.githubIssueUrl ? [`GitHub Issue: ${refs.githubIssueUrl}`] : []),
  ].join("\n");
  const sla = computeIncidentSla({
    severity: incident.severity,
    createdAt: incident.createdAt,
    status: "RESOLVED",
    mitigatedAt: incident.mitigatedAt ?? now,
    resolvedAt: now,
  });

  return {
    generatedAt: now.toISOString(),
    incidentCode: incident.code,
    severity: incident.severity,
    slaOutcome: sla.isBreached ? "BREACHED" : "MET",
    summary: `Insiden ${incident.code} ditutup oleh Tech Lead. ${incident.title}`,
    rootCause: incident.rootCause ?? "Akar masalah belum terdokumentasi.",
    impact: `Layanan: ${serviceName ?? "tidak terpetakan"}. Jumlah permintaan terdampak: ${incident.affectedRequests ?? "belum diketahui"}.`,
    mitigationAndFix,
    recoveryEvidence: evidence.join("\n"),
    preventionNotes: preventionNotes?.trim() ||
      `Tinjau dan verifikasi tindakan mitigasi berikut sebelum insiden serupa terulang: ${incident.immediateMitigation ?? incident.proposedPatch ?? "perkuat pemantauan dan dokumentasikan langkah pemulihan."}`,
  };
}

export async function resolveMitigatedIncident(input: ResolveIncidentInput) {
  const { db } = getDatabase();

  // Check for new commits and reruns outside the transaction before accepting a green snapshot.
  const [snapshot] = await db.select({ check: incidents.recoveryCheck })
    .from(incidents).where(and(eq(incidents.id, input.incidentId), eq(incidents.projectId, input.actor.projectId), eq(incidents.status, "MITIGATED")));
  const previous = snapshot?.check?.pricingCheck;
  let current = null;
  if (previous?.conclusion === "success" && snapshot.check?.prStatus?.merged) {
    const [approval] = await db.select(recoveryApprovalFields).from(approvalRequests)
      .where(and(eq(approvalRequests.incidentId, input.incidentId), eq(approvalRequests.status, "EXECUTED")))
      .orderBy(desc(approvalRequests.createdAt), desc(approvalRequests.id)).limit(1);
    current = await readLivePricingCheck(approval?.externalRefs ?? null);
  }

  return db.transaction(async (tx) => {
    const [incident] = await tx.select().from(incidents)
      .where(and(eq(incidents.id, input.incidentId), eq(incidents.projectId, input.actor.projectId))).for("update").limit(1);

    if (!incident) {
      return { ok: false as const, statusCode: 404 as const, error: "Incident not found." };
    }

    if (incident.status !== "MITIGATED") {
      return {
        ok: false as const,
        statusCode: 409 as const,
        error: "Only mitigated incidents can be resolved.",
      };
    }

    const [latestApproval] = await tx.select(recoveryApprovalFields)
      .from(approvalRequests)
      .where(and(
        eq(approvalRequests.incidentId, incident.id),
        eq(approvalRequests.status, "EXECUTED"),
      ))
      .orderBy(desc(approvalRequests.createdAt), desc(approvalRequests.id))
      .limit(1);
    const refs = latestApproval?.externalRefs ?? null;
    const readiness = recoveryReadiness(incident.recoveryCheck, latestApproval, incident.stackTrace);
    const verified = readiness === "Ready to Resolve";
    const ci = incident.recoveryCheck?.pricingCheck;
    if (snapshot?.check?.checkedAt !== incident.recoveryCheck?.checkedAt ||
        (verified && requiresPricingCheck(latestApproval) &&
          (!ci || !current || current.conclusion !== "success" || current.headSha !== ci.headSha ||
            current.runId !== ci.runId || current.attempt !== ci.attempt))) {
      return { ok: false as const, statusCode: 409 as const, error: "Run a new recovery check to verify the latest evidence." };
    }
    const overrideReason = verified ? null : input.overrideReason?.trim() || null;
    if (!verified && input.confirmUnverified !== true) {
      return {
        ok: false as const,
        statusCode: 409 as const,
        error: readiness + ". Confirm manual resolution and provide a reason to continue.",
      };
    }

    const now = new Date();
    if (!verified && !overrideReason) {
      return { ok: false as const, statusCode: 400 as const, error: "Enter a reason for manual resolution." };
    }
    let serviceName: string | null = null;
    let serviceRestoredToOperational = false;
    let remainingActiveIncidents = 0;
    let serviceHealthStatus: ServiceHealthStatus | null = null;

    if (incident.serviceId) {
      const [service] = await tx.select({ name: services.name })
        .from(services).where(eq(services.id, incident.serviceId)).for("update").limit(1);
      serviceName = service?.name ?? null;

      const remaining = await tx.select({
        severity: incidents.severity,
        refs: approvalRequests.externalRefs,
      }).from(incidents)
        .leftJoin(approvalRequests, and(
          eq(approvalRequests.incidentId, incidents.id),
          eq(approvalRequests.status, "EXECUTED"),
        ))
        .where(and(
          eq(incidents.projectId, incident.projectId),
          eq(incidents.serviceId, incident.serviceId),
          ne(incidents.id, incident.id),
          inArray(incidents.status, ["OPEN", "INVESTIGATING", "WAITING_APPROVAL", "EXECUTING", "MITIGATED"]),
        ));

      remainingActiveIncidents = remaining.length;
      serviceRestoredToOperational = remaining.length === 0;
      const hasOutage = remaining.some(({ severity, refs }) =>
        (refs?.publishedHealth ?? suggestPublicationHealth(severity, "OPERATIONAL")) === "OUTAGE",
      );
      serviceHealthStatus = hasOutage ? "OUTAGE" : "DEGRADED";
      if (serviceRestoredToOperational) serviceHealthStatus = "OPERATIONAL";
      await tx.update(services)
        .set({ healthStatus: serviceHealthStatus, updatedAt: now })
        .where(eq(services.id, incident.serviceId));
    }

    const postmortem = buildPostmortem(incident, serviceName, refs, now, overrideReason, input.preventionNotes);
    const [updatedIncident] = await tx.update(incidents)
      .set({ status: "RESOLVED", resolvedAt: now, postmortem, updatedAt: now })
      .where(eq(incidents.id, incident.id))
      .returning();

    const recoveryMessage = verified
      ? "Pemeriksaan pemulihan berhasil."
      : "Tech Lead menutup insiden secara manual. Pemulihan belum terverifikasi sepenuhnya.";
    const lastCheck = incident.recoveryCheck?.checkedAt;
    const serviceMessage = remainingActiveIncidents > 0
      ? `Masih ada ${remainingActiveIncidents} insiden aktif. Layanan masih ${serviceHealthStatus === "OUTAGE" ? "terhenti" : "terganggu"}.`
      : serviceRestoredToOperational
        ? "Tim mencatat layanan sebagai normal karena tidak ada insiden aktif lain."
        : "Insiden ini tidak terhubung ke layanan tertentu.";

    const [createdStatusUpdate] = await tx.insert(statusUpdates)
      .values({
        projectId: incident.projectId,
        incidentId: incident.id,
        serviceId: incident.serviceId,
        title: `Insiden ${incident.code} selesai`,
        message: `${recoveryMessage} ${lastCheck ? "Pemeriksaan terakhir pada " + lastCheck + "." : "Belum ada pemeriksaan otomatis."} ${serviceMessage}`,
        state: remainingActiveIncidents > 0 ? "MONITORING" : "RESOLVED",
        isPublic: true,
        publishedAt: now,
      })
      .returning();

    let createdRunbook: typeof runbooks.$inferSelect | null = null;
    if (input.saveAsRunbook) {
      const title = input.runbookTitle?.trim() || `Resolusi ${incident.code}: ${incident.title}`;
      const [insertedRunbook] = await tx.insert(runbooks)
        .values({
          projectId: incident.projectId,
          title,
          serviceId: incident.serviceId,
          symptomPattern: [incident.title, incident.stackTrace].filter(Boolean).join("\n"),
          rootCauseSummary: postmortem.rootCause,
          resolutionSteps: [
            "Mitigasi dan perbaikan:",
            postmortem.mitigationAndFix,
            "Bukti pemulihan:",
            postmortem.recoveryEvidence,
            "Pencegahan:",
            postmortem.preventionNotes,
          ].join("\n\n"),
          sourceIncidentId: incident.id,
          createdAt: now,
        })
        .returning();
      createdRunbook = insertedRunbook;
    }

    await tx.insert(auditLogs).values({
      projectId: incident.projectId,
      actorId: input.actor.id,
      actorRole: input.actor.role,
      incidentId: incident.id,
      action: "INCIDENT_RESOLVED",
      metadata: {
        incidentCode: incident.code,
        statusUpdateId: createdStatusUpdate.id,
        runbookId: createdRunbook?.id ?? null,
        serviceRestoredToOperational,
        remainingActiveIncidents,
        serviceHealthStatus,
        confirmedUnverified: !verified,
        overrideReason,
        readiness,
        recoveryCheck: incident.recoveryCheck,
        slaOutcome: postmortem.slaOutcome,
      },
    });

    return {
      ok: true as const,
      incident: attachSla(updatedIncident, now),
      statusUpdate: createdStatusUpdate,
      runbook: createdRunbook,
      serviceRestoredToOperational,
      remainingActiveIncidents,
      serviceHealthStatus,
      confirmedUnverified: !verified && input.confirmUnverified === true,
    };
  });
}
