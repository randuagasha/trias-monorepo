import { localizeDraft } from "./draft-copy";
import { LEGACY_PROJECT_ID } from "../lib/project";
import { getExternalModel, type InvestigationSelection } from "./model-options";
import { EXTERNAL_TOOL, loadExternalTask, currentSnapshot, validateExternalResult } from "./external-task";
import { and, count, eq, gt, inArray, sql } from "drizzle-orm";
import { getDatabase } from "../db";
import { agentSteps, approvalRequests, auditLogs, incidents, projects, services } from "../db/schema";
import { sendEscalationAlertEmail } from "../integrations/email";
import type { RepoFileSnapshot } from "../integrations/github";
import { getRegressionTestPath, isApprovalPrDraft } from "../lib/pr-draft";
import { computeIncidentSla } from "../lib/sla";
import { listServices } from "../modules/services/service";
import { createAuditLog } from "../modules/audit-logs/service";
import {
  INCIDENT_SEVERITIES,
  type AgentStepStatus,
  type ApprovalPrDraft,
  type EscalationSource,
  type IncidentSeverity,
  type IncidentGithubEvidence,
  type IncidentStatus,
  type UserRole,
} from "../types/incident";
import { recordFailure, failureMessage } from "../modules/audit-logs/monitoring";
import { AiRequestError, classifyAiError, requestStructuredJson, type JsonValidationResult } from "./ai-client";
import { buildInvestigationPrompt, buildPrDraftPrompt } from "./prompts";
import {
  fetchGithubDiffTool,
  fetchRepoFileContentTool,
  parseStackTraceTool,
  queryServiceRegistryTool,
  searchRunbooksTool,
  type MatchedRunbook,
  type ServiceRegistrySnapshot,
} from "./tools";

export interface InvestigationContext {
  incidentId: string;
  severity: IncidentSeverity;
  status: IncidentStatus;
}

export interface InvestigationActor {
  projectId: string;
  id: string;
  role: UserRole;
}

export type InvestigationSseEvent =
  | { type: "external_task_ready"; taskId: string }
  | {
      type: "step_started";
      stepOrder: number;
      toolName: string;
      message: string;
    }
  | {
      type: "step_completed";
      stepOrder: number;
      toolName: string;
      status: AgentStepStatus;
      durationMs: number;
      outputSummary: string;
    }
  | {
      type: "step_failed";
      stepOrder: number;
      toolName: string;
      durationMs: number;
      error: string;
    }
  | {
      type: "incident_escalated";
      incidentId: string;
      incidentCode: string;
      escalationSource: EscalationSource;
      escalationReason: string;
      escalatedAt: string;
      alertEmailSent: boolean;
      alertEmailError?: string;
    }
  | {
      type: "investigation_ready";
      incidentId: string;
      incidentCode: string;
      approvalRequestId: string;
      status: "WAITING_APPROVAL";
      severity: IncidentSeverity;
      confidence: number;
      rootCause: string;
      modelUsed: string;
      escalated: boolean;
      escalationSource: EscalationSource | null;
    }
  | {
      type: "error";
      incidentId: string;
      message: string;
    };

interface SynthesizedInvestigationOutput {
  rootCause: string;
  confidence: number;
  severity: IncidentSeverity;
  immediateMitigation: string;
  proposedPatch: string;
  githubIssueTitle: string;
  githubIssueBody: string;
  statusPageDraft: string;
  clientEmailDraft: string;
}

interface AutoEscalationDecision {
  source: "TOOL_FAILURE" | "AI_LOW_CONFIDENCE" | "SLA_BREACH";
  reason: string;
  auditAction:
    | "AGENT_ESCALATED_TOOL_FAILURE"
    | "AGENT_ESCALATED_LOW_CONFIDENCE"
    | "AGENT_ESCALATED_SLA_BREACH";
}

const SEVERITY_RANK: Record<IncidentSeverity, number> = {
  P0: 0,
  P1: 1,
  P2: 2,
  P3: 3,
};

function getLowConfidenceThreshold(): number {
  const parsed = Number(process.env.AI_LOW_CONFIDENCE_THRESHOLD ?? 70);
  if (!Number.isFinite(parsed) || parsed < 0 || parsed > 100) {
    return 70;
  }
  return parsed;
}

function isIncidentSeverity(value: unknown): value is IncidentSeverity {
  return (
    typeof value === "string" &&
    (INCIDENT_SEVERITIES as readonly string[]).includes(value)
  );
}

function requireNonEmptyString(
  obj: Record<string, unknown>,
  key: string,
): string | null {
  const value = obj[key];
  if (typeof value !== "string" || !value.trim()) {
    return null;
  }
  return value.trim();
}

function validateSynthesizedOutput(
  parsed: unknown,
): JsonValidationResult<SynthesizedInvestigationOutput> {
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return { ok: false, error: "Output harus berupa objek JSON." };
  }

  const record = parsed as Record<string, unknown>;
  const rootCause = requireNonEmptyString(record, "rootCause");
  const immediateMitigation = requireNonEmptyString(record, "immediateMitigation");
  const proposedPatch = requireNonEmptyString(record, "proposedPatch");
  const githubIssueTitle = requireNonEmptyString(record, "githubIssueTitle");
  const githubIssueBody = requireNonEmptyString(record, "githubIssueBody");
  const statusPageDraft = requireNonEmptyString(record, "statusPageDraft");
  const clientEmailDraft = requireNonEmptyString(record, "clientEmailDraft");

  if (!rootCause) return { ok: false, error: "Field rootCause wajib berupa string tidak kosong." };
  if (!immediateMitigation) {
    return { ok: false, error: "Field immediateMitigation wajib berupa string tidak kosong." };
  }
  if (!proposedPatch) {
    return { ok: false, error: "Field proposedPatch wajib berupa string tidak kosong." };
  }
  if (!githubIssueTitle) {
    return { ok: false, error: "Field githubIssueTitle wajib berupa string tidak kosong." };
  }
  if (!githubIssueBody) {
    return { ok: false, error: "Field githubIssueBody wajib berupa string tidak kosong." };
  }
  if (!statusPageDraft) {
    return { ok: false, error: "Field statusPageDraft wajib berupa string tidak kosong." };
  }
  if (!clientEmailDraft) {
    return { ok: false, error: "Field clientEmailDraft wajib berupa string tidak kosong." };
  }

  const rawConfidence = record.confidence;
  if (typeof rawConfidence !== "number" || !Number.isFinite(rawConfidence)) {
    return { ok: false, error: "Field confidence wajib berupa angka 0-100." };
  }
  const confidence = Math.max(0, Math.min(100, Math.round(rawConfidence)));

  const rawSeverity = record.severity;
  if (!isIncidentSeverity(rawSeverity)) {
    return { ok: false, error: "Field severity wajib bernilai P0, P1, P2, atau P3." };
  }

  return {
    ok: true,
    data: {
      rootCause,
      confidence,
      severity: rawSeverity,
      immediateMitigation,
      proposedPatch,
      githubIssueTitle,
      githubIssueBody,
      statusPageDraft,
      clientEmailDraft,
    },
  };
}

function validatePrDraft(
  parsed: unknown,
  snapshot: RepoFileSnapshot,
  regressionTestPath: string,
): JsonValidationResult<ApprovalPrDraft> {
  if (
    !isApprovalPrDraft(parsed) ||
    parsed.targetFilePath !== snapshot.path ||
    parsed.testFilePath !== regressionTestPath ||
    parsed.updatedFileContent.trim() === snapshot.content.trim()
  ) {
    return {
      ok: false,
      error: "Draf PR wajib memuat perubahan sumber dan unit test dengan path persis sesuai bukti.",
    };
  }

  return {
    ok: true,
    data: {
      title: parsed.title.trim(),
      body: parsed.body.trim(),
      targetFilePath: parsed.targetFilePath,
      updatedFileContent: parsed.updatedFileContent,
      testFilePath: parsed.testFilePath,
      testFileContent: parsed.testFileContent,
    },
  };
}

function enforceServiceCriticalityFloor(
  proposed: IncidentSeverity,
  serviceCriticality?: IncidentSeverity | null,
): IncidentSeverity {
  if (!serviceCriticality) {
    return proposed;
  }

  return SEVERITY_RANK[proposed] <= SEVERITY_RANK[serviceCriticality]
    ? proposed
    : serviceCriticality;
}

function evaluateAutoEscalation(input: {
  failedTools: Array<{ toolName: string; error: string }>;
  confidence: number;
  severity: IncidentSeverity;
  createdAt: Date;
  now: Date;
}): AutoEscalationDecision | null {
  if (input.failedTools.length > 0) {
    const failedList = input.failedTools.map((t) => t.toolName).join(", ");
    return {
      source: "TOOL_FAILURE",
      auditAction: "AGENT_ESCALATED_TOOL_FAILURE",
      reason: `Eskalasi otomatis: gagal mengumpulkan bukti dari tool (${failedList}). Diperlukan verifikasi manual oleh Tech Lead.`,
    };
  }

  const threshold = getLowConfidenceThreshold();
  if (input.confidence < threshold) {
    return {
      source: "AI_LOW_CONFIDENCE",
      auditAction: "AGENT_ESCALATED_LOW_CONFIDENCE",
      reason: `Eskalasi otomatis: tingkat keyakinan diagnosis AI (${input.confidence}%) berada di bawah ambang batas aman (${threshold}%). Diperlukan verifikasi manual.`,
    };
  }

  const sla = computeIncidentSla({
    severity: input.severity,
    createdAt: input.createdAt,
    status: "WAITING_APPROVAL",
    now: input.now,
  });

  if (sla.isBreached) {
    return {
      source: "SLA_BREACH",
      auditAction: "AGENT_ESCALATED_SLA_BREACH",
      reason: `Eskalasi otomatis: target SLA ${input.severity} (${sla.targetMinutes} menit) telah terlewati sebelum mitigasi dieksekusi.`,
    };
  }

  return null;
}

async function persistAgentStep(input: {
  incidentId: string;
  stepOrder: number;
  toolName: string;
  inputArgs: Record<string, unknown>;
  outputSummary: string;
  durationMs: number;
  status: AgentStepStatus;
}): Promise<void> {
  const { db } = getDatabase();
  await db.insert(agentSteps).values({
    incidentId: input.incidentId,
    stepOrder: input.stepOrder,
    toolName: input.toolName,
    access: "read",
    inputArgs: input.inputArgs,
    outputSummary: input.outputSummary,
    durationMs: input.durationMs,
    status: input.status,
  });
}

type ServiceReader = Pick<ReturnType<typeof getDatabase>["db"], "select">;

async function lockActiveService(tx: ServiceReader, projectId: string, id: string) {
  const [service] = await tx.select({ archivedAt: services.archivedAt }).from(services)
    .where(and(eq(services.id, id), eq(services.projectId, projectId))).for("share");
  if (!service || service.archivedAt) return null;
  return id;
}

export async function runIncidentInvestigation(options: {
  incidentId: string;
  actor: InvestigationActor;
  external?: boolean;
  selection?: InvestigationSelection;
  onEvent?: (event: InvestigationSseEvent) => void;
}): Promise<void> {
  const emit = options.onEvent ?? (() => {});
  const { db } = getDatabase();

  const [incident] = await db
    .select()
    .from(incidents)
    .where(and(eq(incidents.id, options.incidentId), eq(incidents.projectId, options.actor.projectId)))
    .limit(1);

  if (!incident) {
    emit({
      type: "error",
      incidentId: options.incidentId,
      message: "Insiden tidak ditemukan.",
    });
    return;
  }

  if (incident.status !== "OPEN" && incident.status !== "REJECTED") {
    emit({
      type: "error",
      incidentId: incident.id,
      message: `Investigasi hanya dapat dimulai pada status OPEN atau REJECTED (status saat ini: ${incident.status}).`,
    });
    return;
  }

  // Kunci atomik OPEN/REJECTED -> INVESTIGATING sebelum menghapus agent_steps lama agar klik ganda tidak memicu 2 investigasi paralel.
  const locked = await db.transaction(async (tx) => {
    if (!options.external) {
      const projectId = options.actor.projectId;
      await tx.select({ id: projects.id }).from(projects).where(eq(projects.id, projectId)).for("update");
      const configured = Number(process.env.AI_INVESTIGATIONS_PER_DAY);
      const limit = Number.isSafeInteger(configured) && configured >= 0 && process.env.AI_INVESTIGATIONS_PER_DAY?.trim()
        ? configured : 50;
      const [usage] = await tx.select({ total: count() }).from(auditLogs).where(and(
        eq(auditLogs.projectId, projectId), eq(auditLogs.action, "AI_INVESTIGATION_STARTED"),
        gt(auditLogs.createdAt, sql`now() - interval '24 hours'`),
      ));
      if (usage.total >= limit) return "limited" as const;
    }
    if (incident.serviceId && !await lockActiveService(tx, incident.projectId, incident.serviceId)) {
      return "archived" as const;
    }
    const now = new Date();
    const [updated] = await tx
      .update(incidents)
      .set({
        status: "INVESTIGATING",
        rootCause: null,
        confidence: null,
        proposedPatch: null,
        mitigatedAt: null,
        resolvedAt: null,
        recoveryCheck: null,
        postmortem: null,
        immediateMitigation: null,
        githubEvidence: null,
        matchedRunbooks: null,
        escalatedAt: null,
        escalationReason: null,
        escalationSource: null,
        updatedAt: now,
      })
      .where(
        and(
          eq(incidents.id, incident.id),
          inArray(incidents.status, ["OPEN", "REJECTED"]),
        ),
      )
      .returning({ id: incidents.id });

    if (!updated) {
      return false;
    }

    if (!options.external) {
      await tx.insert(auditLogs).values({
        projectId: options.actor.projectId, actorId: options.actor.id, actorRole: options.actor.role,
        incidentId: incident.id, action: "AI_INVESTIGATION_STARTED", metadata: {},
      });
    }
    await tx.delete(agentSteps).where(eq(agentSteps.incidentId, incident.id));
    await tx
      .update(approvalRequests)
      .set({
        status: "REJECTED",
        rejectionReason: "Dibatalkan otomatis karena investigasi dijalankan ulang.",
        decidedAt: now,
        updatedAt: now,
      })
      .where(
        and(
          eq(approvalRequests.incidentId, incident.id),
          eq(approvalRequests.status, "PENDING"),
        ),
      );

    return true;
  });

  if (locked === "archived") {
    emit({ type: "error", incidentId: incident.id, message: "Pulihkan layanan sebelum mengulang investigasi." });
    return;
  }
  if (locked === "limited") {
    await recordFailure({ channel: "ai", reason: "quota", projectId: incident.projectId, incidentId: incident.id });
    emit({ type: "error", incidentId: incident.id,
      message: "Kuota investigasi AI proyek untuk 24 jam terakhir sudah habis. Coba lagi nanti." });
    return;
  }
  if (!locked) {
    emit({
      type: "error",
      incidentId: incident.id,
      message: "Investigasi sedang berjalan atau status insiden sudah berubah.",
    });
    return;
  }

  // --- STEP 1: parse_stack_trace ---
  emit({
    type: "step_started",
    stepOrder: 1,
    toolName: "parse_stack_trace",
    message: "Mengurai stack trace dan sinyal awal insiden...",
  });
  const step1Start = Date.now();
  const registry = await listServices(incident.projectId).catch(() => null);
  const parsedTrace = parseStackTraceTool({
    registry: registry ?? [],
    serviceId: incident.serviceId,
    stackTrace: incident.stackTrace,
    title: incident.title,
    description: incident.description,
  });
  const step1Duration = Date.now() - step1Start;
  const step1Summary = [
    `Tipe: ${parsedTrace.errorType}`,
    parsedTrace.filePath
      ? `Lokasi: ${parsedTrace.filePath}${parsedTrace.lineNumber ? `:${parsedTrace.lineNumber}` : ""}`
      : "Lokasi kode: tidak tersedia pada laporan",
    `Indikasi layanan: ${parsedTrace.serviceHints.join(", ") || "belum teridentifikasi"}`,
  ].join(" | ");

  await persistAgentStep({
    incidentId: incident.id,
    stepOrder: 1,
    toolName: "parse_stack_trace",
    inputArgs: {
      hasStackTrace: Boolean(incident.stackTrace),
      title: incident.title,
    },
    outputSummary: step1Summary,
    durationMs: step1Duration,
    status: "COMPLETE",
  });
  emit({
    type: "step_completed",
    stepOrder: 1,
    toolName: "parse_stack_trace",
    status: "COMPLETE",
    durationMs: step1Duration,
    outputSummary: step1Summary,
  });

  // --- STEPS 2-4: Parallel Read Tools ---
  emit({
    type: "step_started",
    stepOrder: 2,
    toolName: "query_service_registry",
    message: "Memeriksa kritikalitas layanan di Service Impact Registry...",
  });
  emit({
    type: "step_started",
    stepOrder: 3,
    toolName: "search_runbooks",
    message: "Mencari pola insiden historis di basis pengetahuan runbook...",
  });
  emit({
    type: "step_started",
    stepOrder: 4,
    toolName: "fetch_github_diff",
    message: "Mengambil diff commit terbaru dari repositori sandbox GitHub...",
  });

  const [registryStepOutcome, runbooksStepOutcome, githubStepOutcome] = await Promise.all([
    (async (): Promise<{
      snapshot: ServiceRegistrySnapshot;
      error: string | null;
    }> => {
      const started = Date.now();
      try {
        if (!registry) throw new Error("Registri layanan tidak tersedia.");
        const snapshot = queryServiceRegistryTool({
          registry,
          serviceId: incident.serviceId,
          serviceHints: parsedTrace.serviceHints,
        });
        const durationMs = Date.now() - started;
        const summary = snapshot.matchedService
          ? `Layanan terdampak: ${snapshot.matchedService.slug} (${snapshot.matchedService.criticality}, status ${snapshot.matchedService.healthStatus}) dari ${snapshot.services.length} layanan terdaftar.`
          : `Tidak ada layanan spesifik cocok; ${snapshot.services.length} layanan dimuat sebagai konteks.`;

        await persistAgentStep({
          incidentId: incident.id,
          stepOrder: 2,
          toolName: "query_service_registry",
          inputArgs: {
            serviceId: incident.serviceId,
            serviceHints: parsedTrace.serviceHints,
          },
          outputSummary: summary,
          durationMs,
          status: "COMPLETE",
        });
        emit({
          type: "step_completed",
          stepOrder: 2,
          toolName: "query_service_registry",
          status: "COMPLETE",
          durationMs,
          outputSummary: summary,
        });
        return { snapshot, error: null };
      } catch {
        const durationMs = Date.now() - started;
        const errorMessage = "Gagal membaca Service Impact Registry.";

        await persistAgentStep({
          incidentId: incident.id,
          stepOrder: 2,
          toolName: "query_service_registry",
          inputArgs: {
            serviceId: incident.serviceId,
            serviceHints: parsedTrace.serviceHints,
          },
          outputSummary: `Gagal query registri layanan: ${errorMessage}`,
          durationMs,
          status: "FAILED",
        });
        emit({
          type: "step_failed",
          stepOrder: 2,
          toolName: "query_service_registry",
          durationMs,
          error: errorMessage,
        });
        return {
          snapshot: { matchedService: null, services: [] },
          error: errorMessage,
        };
      }
    })(),

    (async (): Promise<{
      matches: MatchedRunbook[];
      error: string | null;
    }> => {
      const started = Date.now();
      const keywords = [...parsedTrace.keywords, ...parsedTrace.serviceHints];
      try {
        const matches = await searchRunbooksTool({
          projectId: incident.projectId,
          keywords,
          serviceId: incident.serviceId,
        });
        const durationMs = Date.now() - started;
        const summary =
          matches.length > 0
            ? `Ditemukan ${matches.length} runbook relevan: ${matches.map((r) => r.title).join("; ")}.`
            : "Belum ada runbook yang cocok dengan gejala ini.";

        await persistAgentStep({
          incidentId: incident.id,
          stepOrder: 3,
          toolName: "search_runbooks",
          inputArgs: { keywords, serviceId: incident.serviceId },
          outputSummary: summary,
          durationMs,
          status: "COMPLETE",
        });
        emit({
          type: "step_completed",
          stepOrder: 3,
          toolName: "search_runbooks",
          status: "COMPLETE",
          durationMs,
          outputSummary: summary,
        });
        return { matches, error: null };
      } catch {
        const durationMs = Date.now() - started;
        const errorMessage = "Gagal mencari basis pengetahuan runbook.";

        await persistAgentStep({
          incidentId: incident.id,
          stepOrder: 3,
          toolName: "search_runbooks",
          inputArgs: { keywords, serviceId: incident.serviceId },
          outputSummary: `Gagal mencari runbook: ${errorMessage}`,
          durationMs,
          status: "FAILED",
        });
        emit({
          type: "step_failed",
          stepOrder: 3,
          toolName: "search_runbooks",
          durationMs,
          error: errorMessage,
        });
        return { matches: [], error: errorMessage };
      }
    })(),

    (async () => {
      const started = Date.now();
      try {
        if (incident.projectId !== LEGACY_PROJECT_ID) {
          const step = {
            stepOrder: 4, toolName: "fetch_github_diff", status: "COMPLETE",
            durationMs: Date.now() - started,
            outputSummary: "Langkah dilewati karena GitHub belum terhubung ke proyek ini.",
          } as const;
          await persistAgentStep({ ...step, incidentId: incident.id, inputArgs: { skipped: true } });
          emit({ type: "step_completed", ...step });
          return { diff: null, targetFileSnapshot: null, error: null };
        }
        const diff = await fetchGithubDiffTool({ hintPath: parsedTrace.filePath });
        let snapshotError = diff.matchedFile ? null : "Stack trace tidak memuat target yang aman untuk Draft PR.";
        const targetFileSnapshot = diff.matchedFile
          ? await fetchRepoFileContentTool(diff.matchedFile).catch((error: unknown) => {
              snapshotError = "Snapshot file tidak tersedia (" +
                (error instanceof Error ? error.name : "galat GitHub") + ").";
              return null;
            })
          : null;
        const snapshotSummary = targetFileSnapshot
          ? " Snapshot file teks tersedia."
          : ` ${snapshotError ?? "Snapshot file teks tidak tersedia."}`;
        const durationMs = Date.now() - started;
        const summary = `Commit ${diff.shortSha} (${diff.commitMessage}) pada ${diff.repository}${diff.matchedFile ? `. Target dari stack trace: ${diff.matchedFile}` : ""}.${snapshotSummary}`;

        await persistAgentStep({
          incidentId: incident.id,
          stepOrder: 4,
          toolName: "fetch_github_diff",
          inputArgs: {
            hintPath: parsedTrace.filePath,
            ...(targetFileSnapshot ? { targetFileSha: targetFileSnapshot.sha } : {}),
          },
          outputSummary: summary,
          durationMs,
          status: "COMPLETE",
        });
        emit({
          type: "step_completed",
          stepOrder: 4,
          toolName: "fetch_github_diff",
          status: "COMPLETE",
          durationMs,
          outputSummary: summary,
        });
        return { diff, targetFileSnapshot, error: null as string | null };
      } catch {
        const durationMs = Date.now() - started;
        const errorMessage = "Gagal mengambil diff commit GitHub.";

        await persistAgentStep({
          incidentId: incident.id,
          stepOrder: 4,
          toolName: "fetch_github_diff",
          inputArgs: { hintPath: parsedTrace.filePath },
          outputSummary: `Gagal mengambil diff GitHub: ${errorMessage}`,
          durationMs,
          status: "FAILED",
        });
        emit({
          type: "step_failed",
          stepOrder: 4,
          toolName: "fetch_github_diff",
          durationMs,
          error: errorMessage,
        });
        return { diff: null, targetFileSnapshot: null, error: errorMessage };
      }
    })(),
  ]);

  const serviceRegistry = registryStepOutcome.snapshot;
  const matchedRunbooks = runbooksStepOutcome.matches;
  const failedTools: Array<{ toolName: string; error: string }> = [];

  if (registryStepOutcome.error) {
    failedTools.push({ toolName: "query_service_registry", error: registryStepOutcome.error });
  }
  if (runbooksStepOutcome.error) {
    failedTools.push({ toolName: "search_runbooks", error: runbooksStepOutcome.error });
  }
  if (githubStepOutcome.error) {
    failedTools.push({ toolName: "fetch_github_diff", error: githubStepOutcome.error });
  }

  if (options.external) {
    try {
      const taskId = await db.transaction(async (tx) => {
        const matchedId = serviceRegistry.matchedService?.id;
        const inferred = !incident.serviceId && matchedId
          ? await lockActiveService(tx, incident.projectId, matchedId) : null;
        await tx.update(incidents).set({
          githubEvidence: githubStepOutcome.diff,
          matchedRunbooks,
          serviceId: incident.serviceId ?? inferred,
          updatedAt: new Date(),
        }).where(eq(incidents.id, incident.id));
        const [step] = await tx.insert(agentSteps).values({
          incidentId: incident.id, stepOrder: 5, toolName: EXTERNAL_TOOL, access: "read",
          status: "RUNNING", durationMs: 0, outputSummary: "Menunggu impor hasil agen eksternal.",
          inputArgs: {
            previousStatus: incident.status,
            requestedModel: options.selection?.model ?? null,
            commandCodeModel: getExternalModel(options.selection?.model)?.cliId ?? null,
            requestedEffort: options.selection?.effort ?? null,
            sourceSha: githubStepOutcome.targetFileSnapshot?.sha ?? null,
            failedTools: failedTools.map(({ toolName }) => toolName),
          },
        }).returning({ id: agentSteps.id });
        await tx.insert(auditLogs).values({
          projectId: incident.projectId,
          actorId: options.actor.id, actorRole: options.actor.role, incidentId: incident.id,
          action: "EXTERNAL_TASK_READY", metadata: { taskId: step.id, incidentCode: incident.code },
        });
        return step.id;
      });
      emit({ type: "external_task_ready", taskId });
    } catch {
      await db.update(incidents).set({ status: incident.status, updatedAt: new Date() })
        .where(and(eq(incidents.id, incident.id), eq(incidents.status, "INVESTIGATING")));
      emit({ type: "error", incidentId: incident.id, message: "Tugas tidak dapat disimpan. Coba lagi." });
    }
    return;
  }

  // --- STEP 5: synthesize_and_draft (LLM) ---
  emit({
    type: "step_started",
    stepOrder: 5,
    toolName: "synthesize_and_draft",
    message: "Menyintesis akar masalah dan menyusun draf aksi HITL...",
  });
  const step5Start = Date.now();
  const regressionTestPath = getRegressionTestPath(incident.code);

  try {
    const prompt = buildInvestigationPrompt({
      incidentCode: incident.code,
      incidentSource: incident.source,
      incidentTitle: incident.title,
      incidentDescription: incident.description,
      affectedRequests: incident.affectedRequests,
      currentSeverity: incident.severity,
      stackTrace: incident.stackTrace,
      parsedTrace,
      serviceRegistry,
      matchedRunbooks,
      githubDiff: githubStepOutcome.diff,
      toolFailures: failedTools,
    });

    const snapshot = githubStepOutcome.targetFileSnapshot;
    const diagnosisPromise = requestStructuredJson({
      ...prompt,
      validate: validateSynthesizedOutput,
      selection: options.selection,
      maxRetries: 2,
    });
    const prPromise = snapshot
      ? requestStructuredJson({
          ...buildPrDraftPrompt({
            incidentCode: incident.code,
            incidentTitle: incident.title,
            incidentDescription: incident.description,
            parsedTrace,
            targetFileSnapshot: snapshot,
            regressionTestPath,
          }),
          validate: (parsed) => validatePrDraft(parsed, snapshot, regressionTestPath),
          selection: options.selection,
          maxRetries: 1,
        }).then(
          (result) => ({ draft: result.data, model: result.modelUsed, warning: null }),
          async (error: unknown) => {
            const failure = classifyAiError(error);
            await recordFailure({ channel: "ai", reason: "draft", httpStatus: failure.httpStatus,
              projectId: incident.projectId, incidentId: incident.id });
            const warning = failure.reason === "timeout"
              ? "Penyusunan Draft PR melewati batas waktu."
              : "Penyusunan Draft PR gagal atau tidak memenuhi validasi.";
            return { draft: null, model: null, warning };
          },
        )
      : Promise.resolve({ draft: null, model: null, warning: "TRIASE belum bisa membaca isi file sumber." });

    const [llmResult, prResult] = await Promise.all([diagnosisPromise, prPromise]);

    await completeInvestigation({
      incident, actor: options.actor, emit, llmResult, prResult, step5Start,
      requestedModel: options.selection?.model,
      requestedEffort: options.selection?.effort,
      criticality: serviceRegistry.matchedService?.criticality,
      serviceId: serviceRegistry.matchedService?.id,
      diff: githubStepOutcome.diff, matchedRunbooks, failedTools,
    });
  } catch (err) {
    const step5Duration = Date.now() - step5Start;
    const failure = err instanceof AiRequestError ? err : null;
    const reason = failure?.reason ?? "persistence";
    const errorMessage = failureMessage("ai", reason, failure?.httpStatus);
    await recordFailure({ channel: "ai", reason, httpStatus: failure?.httpStatus,
      projectId: incident.projectId, incidentId: incident.id });

    await persistAgentStep({
      incidentId: incident.id,
      stepOrder: 5,
      toolName: "synthesize_and_draft",
      inputArgs: {
        requestedModel: options.selection?.model ?? null,
        requestedEffort: options.selection?.effort ?? null,
        matchedRunbooksCount: matchedRunbooks.length,
        hasGithubDiff: Boolean(githubStepOutcome.diff),
        failedToolsCount: failedTools.length,
      },
      outputSummary: `Sintesis LLM gagal: ${errorMessage}`,
      durationMs: step5Duration,
      status: "FAILED",
    });

    await db
      .update(incidents)
      .set({
        status: "OPEN",
        updatedAt: new Date(),
      })
      .where(and(eq(incidents.id, incident.id), eq(incidents.status, "INVESTIGATING")));

    emit({
      type: "step_failed",
      stepOrder: 5,
      toolName: "synthesize_and_draft",
      durationMs: step5Duration,
      error: errorMessage,
    });
    emit({
      type: "error",
      incidentId: incident.id,
      message: errorMessage,
    });
  }
}

export async function importExternalResult(id: string, taskId: string, raw: string, actor: InvestigationActor) {
  const conflict = { ok: false as const, status: 409 as const, error: "Tugas sudah tidak aktif. Muat ulang insiden." };
  const task = await loadExternalTask(id, taskId);
  if (!task) return conflict;
  const source = await currentSnapshot(task);
  if ("error" in source) return { ...conflict, error: source.error };
  const { incident, step, service } = task;
  const result = validateExternalResult(raw, step.id, incident.code, source.snapshot);
  if (!result.ok) return { ...result, status: 400 as const };
  const failed = step.inputArgs.failedTools;
  const approvalRequestId = await completeInvestigation({
    incident, actor, taskId, emit: () => {}, step5Start: step.createdAt.getTime(),
    requestedModel: typeof step.inputArgs.requestedModel === "string" ? step.inputArgs.requestedModel : undefined,
    requestedEffort: typeof step.inputArgs.requestedEffort === "string" ? step.inputArgs.requestedEffort : undefined,
    llmResult: { data: result.diagnosis, modelUsed: "External agent", attempts: 0 },
    prResult: { draft: result.draft, model: result.draft ? "External agent" : null,
      warning: result.draft ? null : "Tanpa snapshot sumber." },
    criticality: service?.criticality, diff: incident.githubEvidence,
    matchedRunbooks: incident.matchedRunbooks ?? [],
    failedTools: Array.isArray(failed) ? failed.map(toolName => ({ toolName, error: "Tidak tersedia" })) : [],
  });
  return approvalRequestId ? { ok: true as const, approvalRequestId } : conflict;
}

async function completeInvestigation({
  incident, actor, taskId, emit, llmResult, prResult, step5Start,
  criticality, serviceId, diff, matchedRunbooks, failedTools, requestedModel, requestedEffort,
}: {
  incident: typeof incidents.$inferSelect;
  actor: InvestigationActor;
  taskId?: string;
  requestedModel?: string;
  requestedEffort?: string;
  emit: (event: InvestigationSseEvent) => void;
  llmResult: { data: SynthesizedInvestigationOutput; modelUsed: string; attempts: number };
  prResult: { draft: ApprovalPrDraft | null; model: string | null; warning: string | null };
  step5Start: number;
  criticality?: IncidentSeverity;
  serviceId?: string;
  diff: IncidentGithubEvidence | null;
  matchedRunbooks: MatchedRunbook[];
  failedTools: Array<{ toolName: string; error: string }>;
}) {
  const { db } = getDatabase();
  const now = new Date();
  const finalSeverity = enforceServiceCriticalityFloor(
    llmResult.data.severity,
    criticality,
  );

  const autoEscalation = evaluateAutoEscalation({
    failedTools,
    confidence: llmResult.data.confidence,
    severity: finalSeverity,
    createdAt: incident.createdAt,
    now,
  });

  const step5Duration = Math.min(2_147_483_647, Date.now() - step5Start);
  const reasoningNote = requestedEffort ? `, reasoning diminta ${requestedEffort}` : "";
  const step5Summary = `Diagnosis selesai (${finalSeverity}, confidence ${llmResult.data.confidence}%, model ${llmResult.modelUsed}${reasoningNote})${autoEscalation ? ` — Auto-escalated (${autoEscalation.source})` : ""}. Usulan dikirim ke Tech Lead untuk ditinjau. ${prResult.draft ? "Draft PR dan unit test tersedia." : prResult.warning}`;

  const resolvedCommitSha = diff?.shortSha ?? incident.commitSha ?? null;

  const approvalRequestId = await db.transaction(async (tx) => {
    const inferred = !incident.serviceId && serviceId
      ? await lockActiveService(tx, incident.projectId, serviceId) : null;
    const step: typeof agentSteps.$inferInsert = {
      incidentId: incident.id,
      stepOrder: 5,
      toolName: taskId ? EXTERNAL_TOOL : "synthesize_and_draft",
      access: "read",
      inputArgs: {
        modelUsed: llmResult.modelUsed,
        requestedModel: requestedModel ?? null,
        requestedEffort: requestedEffort ?? null,
        attempts: llmResult.attempts,
        prDraftModel: prResult.model,
        prDraftWarning: prResult.warning,
        matchedRunbooksCount: matchedRunbooks.length,
        hasGithubDiff: Boolean(diff),
        failedToolsCount: failedTools.length,
      },
      outputSummary: step5Summary,
      durationMs: step5Duration,
      status: "REVIEW",
    };
    if (taskId) {
      const [claimed] = await tx.update(agentSteps).set(step).where(and(
        eq(agentSteps.id, taskId), eq(agentSteps.incidentId, incident.id),
        eq(agentSteps.status, "RUNNING"), eq(agentSteps.toolName, EXTERNAL_TOOL),
      )).returning({ id: agentSteps.id });
      if (!claimed) return null;
      await tx.insert(auditLogs).values({
        projectId: incident.projectId,
        actorId: actor.id, actorRole: actor.role, incidentId: incident.id,
        action: "EXTERNAL_RESULT_IMPORTED", metadata: { taskId, incidentCode: incident.code },
      });
    } else {
      await tx.insert(agentSteps).values(step);
    }

    const [updated] = await tx
      .update(incidents)
      .set({
        serviceId: incident.serviceId ?? inferred,
        status: "WAITING_APPROVAL",
        severity: finalSeverity,
        commitSha: resolvedCommitSha,
        rootCause: llmResult.data.rootCause,
        confidence: llmResult.data.confidence,
        proposedPatch: llmResult.data.proposedPatch,
        immediateMitigation: llmResult.data.immediateMitigation,
        githubEvidence: diff ?? null,
        matchedRunbooks,
        escalatedAt: autoEscalation ? now : incidents.escalatedAt,
        escalationReason: autoEscalation ? autoEscalation.reason : incidents.escalationReason,
        escalationSource: autoEscalation ? autoEscalation.source : incidents.escalationSource,
        updatedAt: now,
      })
      .where(and(eq(incidents.id, incident.id), eq(incidents.status, "INVESTIGATING")))
      .returning({ id: incidents.id });
    if (!updated) return tx.rollback();

    const [createdApproval] = await tx
      .insert(approvalRequests)
      .values({
        incidentId: incident.id,
        status: "PENDING",
        actionsConfig: {
          createGithubIssue: !taskId && incident.projectId === LEGACY_PROJECT_ID,
          updateStatusPage: !taskId,
          sendClientEmail: !taskId && incident.projectId === LEGACY_PROJECT_ID,
          createDraftPr: Boolean(prResult.draft),
        },
        githubIssueTitle: localizeDraft(llmResult.data.githubIssueTitle),
        githubIssueBody: localizeDraft(llmResult.data.githubIssueBody),
        statusPageDraft: localizeDraft(llmResult.data.statusPageDraft),
        clientEmailDraft: localizeDraft(llmResult.data.clientEmailDraft),
        prDraft: prResult.draft,
        updatedAt: now,
      })
      .returning({ id: approvalRequests.id });

    return createdApproval.id;
  });

  if (!approvalRequestId) return null;

  emit({
    type: "step_completed",
    stepOrder: 5,
    toolName: taskId ? EXTERNAL_TOOL : "synthesize_and_draft",
    status: "REVIEW",
    durationMs: step5Duration,
    outputSummary: step5Summary,
  });

  if (autoEscalation) {
    let alertEmailSent = false;
    let alertEmailId: string | null = null;
    let alertEmailError: string | undefined;

    if (incident.projectId !== LEGACY_PROJECT_ID) {
      alertEmailError = "Email eskalasi belum diatur untuk proyek ini.";
    } else {
      try {
        const sent = await sendEscalationAlertEmail({
          incidentCode: incident.code,
          severity: finalSeverity,
          title: incident.title,
          source: autoEscalation.source,
          reason: autoEscalation.reason,
        });
        alertEmailSent = true;
        alertEmailId = sent.emailId;
      } catch (emailErr) {
        await recordFailure({ channel: "email", reason: "escalation",
          projectId: incident.projectId, incidentId: incident.id });
        alertEmailSent = false;
        alertEmailError =
          emailErr instanceof Error ? emailErr.message : "Gagal mengirim email peringatan eskalasi.";
      }
    }

    await createAuditLog({
      projectId: incident.projectId,
      actorId: actor.id,
      actorRole: actor.role,
      incidentId: incident.id,
      action: autoEscalation.auditAction,
      metadata: {
        incidentCode: incident.code,
        escalationSource: autoEscalation.source,
        escalationReason: autoEscalation.reason,
        confidence: llmResult.data.confidence,
        failedTools,
        alertEmailSent,
        alertEmailId,
        alertEmailError: alertEmailError ?? null,
      },
    });

    emit({
      type: "incident_escalated",
      incidentId: incident.id,
      incidentCode: incident.code,
      escalationSource: autoEscalation.source,
      escalationReason: autoEscalation.reason,
      escalatedAt: now.toISOString(),
      alertEmailSent,
      ...(alertEmailError ? { alertEmailError } : {}),
    });
  }

  await createAuditLog({
    projectId: incident.projectId,
    actorId: actor.id,
    actorRole: actor.role,
    incidentId: incident.id,
    action: "AGENT_INVESTIGATION_COMPLETED",
    metadata: {
      incidentCode: incident.code,
      approvalRequestId,
      severity: finalSeverity,
      confidence: llmResult.data.confidence,
      modelUsed: llmResult.modelUsed,
      requestedModel: requestedModel ?? null,
      requestedEffort: requestedEffort ?? null,
      prDraftAvailable: Boolean(prResult.draft),
      prDraftModel: prResult.model,
      prDraftWarning: prResult.warning,
      commitSha: resolvedCommitSha,
      autoEscalated: Boolean(autoEscalation),
      escalationSource: autoEscalation?.source ?? null,
    },
  });

  emit({
    type: "investigation_ready",
    incidentId: incident.id,
    incidentCode: incident.code,
    approvalRequestId,
    status: "WAITING_APPROVAL",
    severity: finalSeverity,
    confidence: llmResult.data.confidence,
    rootCause: llmResult.data.rootCause,
    modelUsed: llmResult.modelUsed,
    escalated: Boolean(autoEscalation),
    escalationSource: autoEscalation?.source ?? null,
  });
  return approvalRequestId;
}
