import { LEGACY_PROJECT_ID } from "../../lib/project";
import { and, desc, eq, exists, lte } from "drizzle-orm";
import {
  createDraftPrTool,
  createGithubIssueTool,
  publishStatusUpdateTool,
  sendClientEmailTool,
} from "../../agent/tools";
import { getDatabase } from "../../db";
import { agentSteps, approvalRequests, incidents, services, users } from "../../db/schema";
import { fetchDraftBase, fetchPricingCheck } from "../../integrations/github";
import { getDefaultClientEmail } from "../../integrations/email";
import { checkDraftTarget, getRegressionTestPath, isApprovalPrDraft } from "../../lib/pr-draft";
import { computeIncidentSla } from "../../lib/sla";
import type {
  ApprovalActionsConfig,
  ApprovalExternalRefs,
  ApprovalPrDraft,
  PublicationHealth,
  UserRole,
} from "../../types/incident";
import { recordFailure } from "../audit-logs/monitoring";
import { createAuditLog } from "../audit-logs/service";

export interface ApprovalActor {
  projectId: string;
  id: string;
  role: UserRole;
}

export interface ApproveActionInput {
  actionsConfig?: ApprovalActionsConfig;
  prDraft?: ApprovalPrDraft;
  githubIssueTitle?: string;
  githubIssueBody?: string;
  statusPageState?: ApprovalExternalRefs["statusPageState"];
  targetHealth?: PublicationHealth;
  statusPageDraft?: string;
  clientEmailDraft?: string;
  clientEmailRecipient?: string;
}

export interface ApprovalActionError {
  action: "create_github_issue" | "publish_status_update" | "send_client_email" | "create_draft_pr";
  error: string;
}

export async function readDraftBase(approvalId: string) {
  const { db } = getDatabase();
  const [row] = await db.select({
    draft: approvalRequests.prDraft,
    evidence: incidents.githubEvidence,
    args: agentSteps.inputArgs,
  }).from(approvalRequests)
    .innerJoin(incidents, eq(incidents.id, approvalRequests.incidentId))
    .innerJoin(agentSteps, eq(agentSteps.incidentId, incidents.id))
    .where(and(
      eq(approvalRequests.id, approvalId),
      eq(incidents.projectId, LEGACY_PROJECT_ID),
      eq(agentSteps.stepOrder, 4),
      eq(agentSteps.toolName, "fetch_github_diff"),
      eq(agentSteps.status, "COMPLETE"),
      lte(agentSteps.createdAt, approvalRequests.createdAt),
    )).orderBy(desc(agentSteps.createdAt)).limit(1);
  if (!row?.draft || !row.evidence || row.draft.targetFilePath !== row.evidence.matchedFile) return null;
  const sha = row.args.targetFileSha;
  return typeof sha === "string" ? fetchDraftBase(row.evidence.repository, sha) : null;
}

export async function readPricingCheck(approvalId: string) {
  const { db } = getDatabase();
  const [approval] = await db.select({
    refs: approvalRequests.externalRefs,
    draft: approvalRequests.prDraft,
  }).from(approvalRequests)
    .innerJoin(incidents, eq(incidents.id, approvalRequests.incidentId)).where(and(
    eq(incidents.projectId, LEGACY_PROJECT_ID),
    eq(approvalRequests.id, approvalId), eq(approvalRequests.status, "EXECUTED"),
  )).limit(1);

  const refs = approval?.refs;
  if (!refs?.githubPrNumber || !refs.githubPrBranch || approval.draft?.targetFilePath !== "src/services/pricing.ts") {
    return null;
  }

  const check = await fetchPricingCheck(refs.githubPrNumber, refs.githubPrBranch);
  if (!check) return null;

  // Compare the JSON snapshot to avoid overwriting results from another viewer.
  await db.update(approvalRequests)
    .set({ externalRefs: { ...refs, pricingCheck: check } })
    .where(and(eq(approvalRequests.id, approvalId), eq(approvalRequests.externalRefs, refs)));
  return check;
}

export async function listApprovals(projectId: string) {
  const { db } = getDatabase();

  const rows = await db
    .select({
      approval: approvalRequests,
      incident: {
        id: incidents.id,
        code: incidents.code,
        title: incidents.title,
        status: incidents.status,
        severity: incidents.severity,
        serviceId: incidents.serviceId,
        rootCause: incidents.rootCause,
        confidence: incidents.confidence,
        escalatedAt: incidents.escalatedAt,
        escalationReason: incidents.escalationReason,
        escalationSource: incidents.escalationSource,
        createdAt: incidents.createdAt,
        mitigatedAt: incidents.mitigatedAt,
        resolvedAt: incidents.resolvedAt,
      },
      service: {
        id: services.id,
        slug: services.slug,
        name: services.name,
        criticality: services.criticality,
        healthStatus: services.healthStatus,
      },
      decidedByUser: {
        id: users.id,
        name: users.name,
        email: users.email,
        role: users.role,
      },
    })
    .from(approvalRequests)
    .innerJoin(incidents, eq(approvalRequests.incidentId, incidents.id))
    .leftJoin(services, eq(incidents.serviceId, services.id))
    .leftJoin(users, eq(approvalRequests.decidedBy, users.id))
    .where(eq(incidents.projectId, projectId))
    .orderBy(desc(approvalRequests.createdAt));

  const now = new Date();
  return rows.map((row) => ({
    ...row.approval,
    incident: {
      ...row.incident,
      sla: computeIncidentSla({
        severity: row.incident.severity,
        createdAt: row.incident.createdAt,
        status: row.incident.status,
        mitigatedAt: row.incident.mitigatedAt,
        resolvedAt: row.incident.resolvedAt,
        now,
      }),
    },
    service: row.service?.id ? row.service : null,
    decidedByUser: row.decidedByUser?.id ? row.decidedByUser : null,
  }));
}

export function requiresManagedIntegration(actions?: ApprovalActionsConfig) {
  return Boolean(actions?.createGithubIssue || actions?.createDraftPr || actions?.sendClientEmail);
}

export async function approveAndExecuteRequest(
  approvalId: string,
  actor: ApprovalActor,
  input: ApproveActionInput,
) {
  if (actor.role !== "TECH_LEAD") {
    return {
      ok: false as const,
      statusCode: 403 as const,
      error: "Aksi ini hanya diizinkan untuk role TECH_LEAD.",
    };
  }

  const { db } = getDatabase();

  const [existingRow] = await db
    .select({
      approval: approvalRequests,
      incident: incidents,
    })
    .from(approvalRequests)
    .innerJoin(incidents, eq(approvalRequests.incidentId, incidents.id))
    .where(and(eq(approvalRequests.id, approvalId), eq(incidents.projectId, actor.projectId)))
    .limit(1);

  if (!existingRow) {
    return {
      ok: false as const,
      statusCode: 404 as const,
      error: "Permintaan persetujuan tidak ditemukan.",
    };
  }

  if (existingRow.approval.status !== "PENDING" || existingRow.incident.status !== "WAITING_APPROVAL") {
    return {
      ok: false as const,
      statusCode: 409 as const,
      error: "Permintaan persetujuan sudah diproses atau sedang dieksekusi.",
    };
  }

  const nextActionsConfig: ApprovalActionsConfig =
    input.actionsConfig ?? existingRow.approval.actionsConfig;
  if (actor.projectId !== LEGACY_PROJECT_ID &&
      requiresManagedIntegration(nextActionsConfig)) {
    return { ok: false as const, statusCode: 403 as const, error: "GitHub dan email belum terhubung ke project ini." };
  }
  if (input.statusPageState && !nextActionsConfig.updateStatusPage) {
    return { ok: false as const, statusCode: 400 as const, error: "Pilih pembaruan status publik untuk mengatur tahap penanganan." };
  }
  if (input.targetHealth && (!nextActionsConfig.updateStatusPage || !existingRow.incident.serviceId)) {
    return { ok: false as const, statusCode: 400 as const, error: "Pilih publikasi status untuk layanan terkait." };
  }
  const savedPrDraft = existingRow.approval.prDraft;
  let nextPrDraft = savedPrDraft;
  let prSource: { expectedRepository: string; expectedSourceSha: string } | null = null;

  const selectedCount = [
    nextActionsConfig.createGithubIssue,
    nextActionsConfig.updateStatusPage,
    nextActionsConfig.sendClientEmail,
    Boolean(nextActionsConfig.createDraftPr && nextPrDraft),
  ].filter(Boolean).length;

  if (selectedCount === 0) {
    return {
      ok: false as const,
      statusCode: 400 as const,
      error: "Pilih minimal satu aksi remediasi sebelum menyetujui.",
    };
  }

  if (nextActionsConfig.createDraftPr) {
    const candidate = input.prDraft ?? savedPrDraft;
    const evidence = existingRow.incident.githubEvidence;
    if (
      !savedPrDraft ||
      !isApprovalPrDraft(candidate) ||
      !evidence ||
      candidate.targetFilePath !== savedPrDraft.targetFilePath ||
      checkDraftTarget(existingRow.incident.stackTrace, evidence.matchedFile, candidate.targetFilePath).mismatch ||
      candidate.testFilePath !== savedPrDraft.testFilePath ||
      candidate.testFilePath !== getRegressionTestPath(existingRow.incident.code)
    ) {
      return {
        ok: false as const,
        statusCode: 400 as const,
        error: "Draf PR tidak tersedia atau target tidak cocok dengan stack trace dan bukti investigasi. Ulangi investigasi.",
      };
    }

    const [sourceStep] = await db
      .select({ inputArgs: agentSteps.inputArgs })
      .from(agentSteps)
      .where(and(
        eq(agentSteps.incidentId, existingRow.incident.id),
        eq(agentSteps.stepOrder, 4),
        eq(agentSteps.toolName, "fetch_github_diff"),
        eq(agentSteps.status, "COMPLETE"),
      ))
      .limit(1);
    const snapshotSha = sourceStep?.inputArgs.targetFileSha;
    if (typeof snapshotSha !== "string" || !/^[0-9a-f]{40}$/i.test(snapshotSha)) {
      return {
        ok: false as const,
        statusCode: 400 as const,
        error: "Versi file sumber untuk draf PR tidak tersedia. Jalankan kembali investigasi.",
      };
    }

    nextPrDraft = candidate;
    prSource = { expectedRepository: evidence.repository, expectedSourceSha: snapshotSha };
  }
  const nextGithubTitle =
    input.githubIssueTitle?.trim() || existingRow.approval.githubIssueTitle;
  const nextGithubBody =
    input.githubIssueBody?.trim() || existingRow.approval.githubIssueBody;
  const nextStatusDraft =
    input.statusPageDraft?.trim() || existingRow.approval.statusPageDraft;
  const nextEmailDraft =
    input.clientEmailDraft?.trim() || existingRow.approval.clientEmailDraft;

  // Transaksi singkat: kunci status PENDING -> EXECUTING secara atomik untuk idempotency.
  const lockedApproval = await db.transaction(async (tx) => {
    const now = new Date();
    const [locked] = await tx
      .update(approvalRequests)
      .set({
        status: "EXECUTING",
        actionsConfig: nextActionsConfig,
        githubIssueTitle: nextGithubTitle,
        githubIssueBody: nextGithubBody,
        statusPageDraft: nextStatusDraft,
        clientEmailDraft: nextEmailDraft,
        prDraft: nextPrDraft,
        updatedAt: now,
      })
      .where(
        and(
          eq(approvalRequests.id, approvalId),
          eq(approvalRequests.status, "PENDING"),
          exists(tx.select({ id: incidents.id }).from(incidents).where(and(
            eq(incidents.id, approvalRequests.incidentId),
            eq(incidents.status, "WAITING_APPROVAL"),
          ))),
        ),
      )
      .returning();

    if (!locked) {
      return null;
    }

    await tx
      .update(incidents)
      .set({
        status: "EXECUTING",
        updatedAt: now,
      })
      .where(eq(incidents.id, locked.incidentId));

    return locked;
  });

  if (!lockedApproval) {
    return {
      ok: false as const,
      statusCode: 409 as const,
      error: "Permintaan persetujuan sudah diproses atau sedang dieksekusi.",
    };
  }

  // Jalankan aksi eksternal DI LUAR transaksi DB agar pool max=1 tidak tertahan.
  const externalRefs: ApprovalExternalRefs = {};
  const actionErrors: ApprovalActionError[] = [];
  let succeededCount = 0;

  if (nextActionsConfig.createGithubIssue) {
    try {
      const issue = await createGithubIssueTool({
        title: nextGithubTitle,
        body: nextGithubBody,
        labels: ["triase-incident", existingRow.incident.severity.toLowerCase()],
      });
      externalRefs.githubIssueUrl = issue.issueUrl;
      externalRefs.githubIssueNumber = issue.issueNumber;
      succeededCount += 1;
    } catch (err) {
      actionErrors.push({
        action: "create_github_issue",
        error: err instanceof Error ? err.message : "Gagal membuat GitHub Issue.",
      });
    }
  }

  if (nextActionsConfig.updateStatusPage) {
    try {
      const state = input.statusPageState ?? "INVESTIGATING";
      const published = await publishStatusUpdateTool({
        projectId: actor.projectId,
        incidentId: existingRow.incident.id,
        serviceId: existingRow.incident.serviceId,
        severity: existingRow.incident.severity,
        targetHealth: input.targetHealth,
        title: `Penanganan Insiden ${existingRow.incident.code}`,
        message: nextStatusDraft,
        state,
      });
      externalRefs.statusPageState = state;
      externalRefs.statusUpdateId = published.statusUpdateId;
      if (published.serviceHealthUpdated) externalRefs.publishedHealth = published.serviceHealthUpdated;
      succeededCount += 1;
    } catch (err) {
      actionErrors.push({
        action: "publish_status_update",
        error: err instanceof Error ? err.message : "Gagal menerbitkan pembaruan halaman status.",
      });
    }
  }

  if (nextActionsConfig.sendClientEmail) {
    try {
      const recipient = input.clientEmailRecipient?.trim() || getDefaultClientEmail();
      const sent = await sendClientEmailTool({
        to: recipient,
        subject: `[TRIASE ${existingRow.incident.code}] Pembaruan Penanganan Insiden`,
        body: nextEmailDraft,
      });
      externalRefs.clientEmailId = sent.emailId;
      succeededCount += 1;
    } catch (err) {
      await recordFailure({ channel: "email", reason: "client",
        projectId: actor.projectId, incidentId: existingRow.incident.id });
      actionErrors.push({
        action: "send_client_email",
        error: err instanceof Error ? err.message : "Gagal mengirim email notifikasi klien.",
      });
    }
  }

  if (nextActionsConfig.createDraftPr && nextPrDraft && prSource) {
    try {
      const draftPr = await createDraftPrTool({
        ...nextPrDraft,
        ...prSource,
        approvalId,
        incidentCode: existingRow.incident.code,
      });
      externalRefs.githubPrUrl = draftPr.prUrl;
      externalRefs.githubPrNumber = draftPr.prNumber;
      externalRefs.githubPrBranch = draftPr.branchName;
      succeededCount += 1;
    } catch (error) {
      actionErrors.push({
        action: "create_draft_pr",
        error: error instanceof Error ? error.message : "Gagal membuat Draft Pull Request.",
      });
    }
  }

  const completedAt = new Date();

  if (selectedCount > 0 && succeededCount === 0) {
    await db.transaction(async (tx) => {
      await tx
        .update(approvalRequests)
        .set({
          status: "PENDING",
          updatedAt: completedAt,
        })
        .where(eq(approvalRequests.id, approvalId));

      await tx
        .update(incidents)
        .set({
          status: "WAITING_APPROVAL",
          updatedAt: completedAt,
        })
        .where(eq(incidents.id, existingRow.incident.id));
    });

    await createAuditLog({
      projectId: actor.projectId,
      actorId: actor.id,
      actorRole: actor.role,
      incidentId: existingRow.incident.id,
      action: "APPROVAL_EXECUTION_FAILED",
      metadata: {
        approvalRequestId: approvalId,
        incidentCode: existingRow.incident.code,
        actionErrors,
      },
    });

    return {
      ok: false as const,
      statusCode: 502 as const,
      error: "Seluruh aksi eksternal yang dipilih gagal dijalankan. Status dikembalikan ke PENDING agar dapat dicoba ulang.",
      actionErrors,
    };
  }

  const finalizedApproval = await db.transaction(async (tx) => {
    const [updated] = await tx
      .update(approvalRequests)
      .set({
        status: "EXECUTED",
        decidedBy: actor.id,
        decidedAt: completedAt,
        externalRefs,
        updatedAt: completedAt,
      })
      .where(eq(approvalRequests.id, approvalId))
      .returning();

    await tx
      .update(incidents)
      .set({
        status: "MITIGATED",
        mitigatedAt: completedAt,
        updatedAt: completedAt,
      })
      .where(eq(incidents.id, existingRow.incident.id));

    return updated;
  });

  await createAuditLog({
    projectId: actor.projectId,
    actorId: actor.id,
    actorRole: actor.role,
    incidentId: existingRow.incident.id,
    action: "APPROVAL_EXECUTED",
    metadata: {
      approvalRequestId: approvalId,
      incidentCode: existingRow.incident.code,
      actionsConfig: nextActionsConfig,
      externalRefs,
      actionErrors,
      wasEscalated: Boolean(existingRow.incident.escalatedAt),
      escalationSource: existingRow.incident.escalationSource ?? null,
    },
  });

  return {
    ok: true as const,
    item: finalizedApproval,
    incidentStatus: "MITIGATED" as const,
    externalRefs,
    actionErrors,
  };
}

export async function rejectApprovalRequest(
  approvalId: string,
  actor: ApprovalActor,
  rejectionReason: string,
) {
  const { db } = getDatabase();

  const [existing] = await db
    .select({
      approval: approvalRequests,
      incidentCode: incidents.code,
    })
    .from(approvalRequests)
    .innerJoin(incidents, eq(approvalRequests.incidentId, incidents.id))
    .where(and(eq(approvalRequests.id, approvalId), eq(incidents.projectId, actor.projectId)))
    .limit(1);

  if (!existing) {
    return {
      ok: false as const,
      statusCode: 404 as const,
      error: "Permintaan persetujuan tidak ditemukan.",
    };
  }

  const decidedAt = new Date();
  const trimmedReason = rejectionReason.trim();

  const rejected = await db.transaction(async (tx) => {
    const [updated] = await tx
      .update(approvalRequests)
      .set({
        status: "REJECTED",
        rejectionReason: trimmedReason,
        decidedBy: actor.id,
        decidedAt,
        updatedAt: decidedAt,
      })
      .where(
        and(eq(approvalRequests.id, approvalId), eq(approvalRequests.status, "PENDING")),
      )
      .returning();

    if (!updated) {
      return null;
    }

    await tx
      .update(incidents)
      .set({
        status: "REJECTED",
        updatedAt: decidedAt,
      })
      .where(eq(incidents.id, updated.incidentId));

    return updated;
  });

  if (!rejected) {
    return {
      ok: false as const,
      statusCode: 409 as const,
      error: "Permintaan persetujuan sudah diproses sebelumnya dan tidak dapat ditolak lagi.",
    };
  }

  await createAuditLog({
    projectId: actor.projectId,
    actorId: actor.id,
    actorRole: actor.role,
    incidentId: rejected.incidentId,
    action: "APPROVAL_REJECTED",
    metadata: {
      approvalRequestId: approvalId,
      incidentCode: existing.incidentCode,
      rejectionReason: trimmedReason,
    },
  });

  return {
    ok: true as const,
    item: rejected,
    incidentStatus: "REJECTED" as const,
  };
}
