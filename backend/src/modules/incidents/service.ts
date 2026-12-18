import { randomBytes } from "node:crypto";
import { and, asc, desc, eq, inArray, isNull, sql, type SQL } from "drizzle-orm";
import { getDatabase } from "../../db";
import {
  agentSteps,
  approvalRequests,
  incidents,
  runbooks,
  services,
  statusUpdates,
} from "../../db/schema";
import { sendEscalationAlertEmail } from "../../integrations/email";
import { computeIncidentSla } from "../../lib/sla";
import type {
  EscalationSource,
  IncidentSeverity,
  IncidentSlaInfo,
  IncidentSource,
  IncidentStatus,
  UserRole,
} from "../../types/incident";
import { createAuditLog } from "../audit-logs/service";

export type SimulationScenario = "checkout_pool" | "notification_retry";

export interface IncidentListFilter {
  status?: IncidentStatus;
  severity?: IncidentSeverity;
}

export interface CreateIncidentReportInput {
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
}

export interface EscalateIncidentInput {
  incidentId: string;
  reason: string;
  actor: {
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
      "TimeoutError: Pool.acquire() timed out after 5000ms (active=12/12, waiting=42)\n    at Pool.acquire (src/checkout.ts:184:19)\n    at handleCheckoutRequest (src/checkout.ts:219:14)\n    at dispatchRoute (src/server.ts:74:11)",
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
      "TimeoutError: SMTP relay handshake timed out after 5000ms\n    at sendTransactionalMail (src/integrations/mailer.ts:64:11)\n    at processNotificationJob (src/workers/notify.ts:91:18)",
    commitSha: "3b8e7d0",
  },
};

function attachSla<
  T extends {
    severity: IncidentSeverity;
    createdAt: Date;
    status: IncidentStatus;
  },
>(row: T, now = new Date()): T & { sla: IncidentSlaInfo } {
  return {
    ...row,
    sla: computeIncidentSla({
      severity: row.severity,
      createdAt: row.createdAt,
      status: row.status,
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
  const conditions: SQL[] = [];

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

  const rows =
    conditions.length > 0
      ? await baseQuery
          .where(and(...conditions))
          .orderBy(desc(activeEscalatedPriority), desc(incidents.createdAt))
      : await baseQuery.orderBy(desc(activeEscalatedPriority), desc(incidents.createdAt));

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

export async function getIncidentDetail(id: string) {
  const { db } = getDatabase();

  const [incidentRow] = await db
    .select({
      incident: incidents,
      service: services,
    })
    .from(incidents)
    .leftJoin(services, eq(incidents.serviceId, services.id))
    .where(eq(incidents.id, id))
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
    service: incidentRow.service ?? null,
    agentSteps: steps,
    approvalRequests: approvals,
  });
}

export async function findIncidentSummaryById(id: string) {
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
    .where(eq(incidents.id, id))
    .limit(1);

  return row ?? null;
}

export async function createSimulatedIncident(scenario: SimulationScenario) {
  const { db } = getDatabase();
  const preset = SIMULATION_SCENARIOS[scenario];

  const [serviceRow] = await db
    .select()
    .from(services)
    .where(eq(services.slug, preset.serviceSlug))
    .limit(1);

  const code = await generateUniqueIncidentCode(preset.baseCode);
  const now = new Date();

  const [created] = await db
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
}

export async function createReportedIncident(input: CreateIncidentReportInput) {
  const { db } = getDatabase();
  const normalizedSlug = input.serviceSlug?.trim().toLowerCase();

  const [serviceRow] = normalizedSlug
    ? await db.select().from(services).where(eq(services.slug, normalizedSlug)).limit(1)
    : [];

  const prefix = normalizedSlug
    ? normalizedSlug.replace(/[^a-z0-9]/gi, "").slice(0, 3).toUpperCase() || "INC"
    : "INC";
  const randomDigits = String(1000 + (randomBytes(2).readUInt16BE(0) % 9000));
  const code = await generateUniqueIncidentCode(`TR-${randomDigits}-${prefix}`);
  const now = new Date();

  const [created] = await db
    .insert(incidents)
    .values({
      code,
      source: input.source,
      title: input.title.trim(),
      description: input.description.trim(),
      serviceId: serviceRow?.id ?? null,
      status: "OPEN",
      severity: serviceRow?.criticality ?? "P2",
      stackTrace: input.stackTrace?.trim() || null,
      affectedRequests: Math.max(0, Math.round(input.affectedRequests ?? 0)),
      createdAt: now,
      updatedAt: now,
    })
    .returning();

  return attachSla(created, now);
}

export async function escalateIncident(input: EscalateIncidentInput) {
  const { db } = getDatabase();

  const [existing] = await db
    .select()
    .from(incidents)
    .where(eq(incidents.id, input.incidentId))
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
    alertEmail = {
      sent: false,
      error: err instanceof Error ? err.message : "Gagal mengirim email peringatan eskalasi.",
    };
  }

  await createAuditLog({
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

export async function resolveMitigatedIncident(input: ResolveIncidentInput) {
  const { db } = getDatabase();

  const [incident] = await db
    .select()
    .from(incidents)
    .where(eq(incidents.id, input.incidentId))
    .limit(1);

  if (!incident) {
    return { ok: false as const, statusCode: 404 as const, error: "Insiden tidak ditemukan." };
  }

  if (incident.status !== "MITIGATED") {
    return {
      ok: false as const,
      statusCode: 409 as const,
      error: `Insiden hanya dapat dituntaskan dari status MITIGATED (status saat ini: ${incident.status}).`,
    };
  }

  const now = new Date();

  const result = await db.transaction(async (tx) => {
    const [updatedIncident] = await tx
      .update(incidents)
      .set({
        status: "RESOLVED",
        updatedAt: now,
      })
      .where(and(eq(incidents.id, incident.id), eq(incidents.status, "MITIGATED")))
      .returning();

    if (!updatedIncident) {
      return null;
    }

    if (incident.serviceId) {
      await tx
        .update(services)
        .set({
          healthStatus: "OPERATIONAL",
          updatedAt: now,
        })
        .where(eq(services.id, incident.serviceId));
    }

    const [createdStatusUpdate] = await tx
      .insert(statusUpdates)
      .values({
        incidentId: incident.id,
        serviceId: incident.serviceId,
        title: `Insiden ${incident.code} Telah Dituntaskan`,
        message: `Layanan telah kembali beroperasi normal setelah mitigasi untuk "${incident.title}" diverifikasi oleh tim engineering.`,
        state: "RESOLVED",
        isPublic: true,
        publishedAt: now,
      })
      .returning();

    let createdRunbook: typeof runbooks.$inferSelect | null = null;
    if (input.saveAsRunbook) {
      const title =
        input.runbookTitle?.trim() || `Resolusi ${incident.code}: ${incident.title}`;

      const [insertedRunbook] = await tx
        .insert(runbooks)
        .values({
          title,
          serviceId: incident.serviceId,
          symptomPattern: [incident.title, incident.stackTrace].filter(Boolean).join("\n"),
          rootCauseSummary: incident.rootCause ?? incident.description,
          resolutionSteps:
            incident.proposedPatch ??
            "Verifikasi mitigasi dan pastikan kesehatan layanan kembali OPERATIONAL.",
          sourceIncidentId: incident.id,
          createdAt: now,
        })
        .returning();

      createdRunbook = insertedRunbook;
    }

    return {
      incident: attachSla(updatedIncident, now),
      statusUpdate: createdStatusUpdate,
      runbook: createdRunbook,
    };
  });

  if (!result) {
    return {
      ok: false as const,
      statusCode: 409 as const,
      error: "Insiden sudah berubah status sebelum sempat dituntaskan.",
    };
  }

  return { ok: true as const, ...result };
}
