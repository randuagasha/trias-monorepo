import { LEGACY_PROJECT_ID } from "../../lib/project";
import { investigationOptions, loadInvestigationModels, resolveInvestigationSelection } from "../../agent/model-options";
import { demoMode } from "../../lib/mode";
import { buildTaskMarkdown, cancelExternalTask, currentSnapshot, loadExternalTask } from "../../agent/external-task";
import { Elysia, t } from "elysia";
import {
  importExternalResult,
  runIncidentInvestigation,
  type InvestigationSseEvent,
} from "../../agent/orchestrator";
import { checkRateLimit } from "../../lib/rate-limit";
import { isValidUuid } from "../../lib/validation";
import { createAuditLog } from "../audit-logs/service";
import { recordFailure } from "../audit-logs/monitoring";
import { identifyWebhook, receiveWebhook } from "./webhook";
import { webhookCredential, requireSession, requireTechLead } from "../auth/guard";
import {
  createReportedIncident,
  createSimulatedIncident,
  escalateIncident,
  findIncidentSummaryById,
  getIncidentDetail,
  listIncidents,
  resolveMitigatedIncident,
  verifyIncidentRecovery,
} from "./service";

const incidentStatusSchema = t.Union([
  t.Literal("OPEN"),
  t.Literal("INVESTIGATING"),
  t.Literal("WAITING_APPROVAL"),
  t.Literal("EXECUTING"),
  t.Literal("MITIGATED"),
  t.Literal("RESOLVED"),
  t.Literal("REJECTED"),
]);

const incidentSeveritySchema = t.Union([
  t.Literal("P0"),
  t.Literal("P1"),
  t.Literal("P2"),
  t.Literal("P3"),
]);

function formatSseFrame(event: InvestigationSseEvent): string {
  return `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`;
}

const taskParams = t.Object({
  id: t.String({ format: "uuid" }),
  taskId: t.String({ format: "uuid" }),
});

async function trackInvalidReport(request: Request, malformed: boolean) {
  if (!request.headers.has("x-webhook-key")) return;
  const credential = webhookCredential(request);
  const projectId = credential && malformed && !request.headers.has("authorization")
    ? await identifyWebhook(credential).catch(() => undefined) : undefined;
  await recordFailure({ channel: "webhook", reason: malformed ? "format" : "server",
    httpStatus: malformed ? 422 : 500, projectId });
}

export const incidentsRoutes = new Elysia({ name: "incidents", prefix: "/incidents" })
  .onError(async ({ request, code, status }) => {
    if (!new URL(request.url).pathname.endsWith("/report")) return;
    const invalid = code === "VALIDATION" || code === "PARSE";
    await trackInvalidReport(request, invalid);
    if (invalid) {
      return status(422, { error: "Format laporan tidak valid. Periksa JSON, judul, deskripsi dan jumlah permintaan." });
    }
    return status(500, { error: "Laporan gagal diproses. Coba lagi nanti." });
  })
  .get(
    "/",
    async ({ query, request, status }) => {
      const auth = await requireSession(request);
      if (!auth.ok) {
        return status(auth.statusCode, { error: auth.error });
      }

      const items = await listIncidents({
        projectId: auth.user.projectId,
        status: query.status,
        severity: query.severity,
      });

      return { items };
    },
    {
      query: t.Object({
        status: t.Optional(incidentStatusSchema),
        severity: t.Optional(incidentSeveritySchema),
      }),
    },
  )
  .post(
    "/simulate",
    async ({ body, request, set, status }) => {
      if (!demoMode) return status(404, { error: "Tidak ditemukan." });
      const auth = await requireSession(request);
      if (!auth.ok) {
        return status(auth.statusCode, { error: auth.error });
      }

      if (auth.user.projectId !== LEGACY_PROJECT_ID) return status(403, { error: "Integrasi ini belum tersedia di project Anda." });
      const rateLimit = checkRateLimit("incidents:simulate", request);
      if (!rateLimit.allowed) {
        set.headers["Retry-After"] = String(rateLimit.retryAfterSeconds);
        return status(429, { error: rateLimit.error });
      }

      const scenario = body?.scenario ?? "checkout_pool";
      const created = await createSimulatedIncident(scenario);

      await createAuditLog({
        projectId: auth.user.projectId,
        actorId: auth.user.id,
        actorRole: auth.user.role,
        incidentId: created.id,
        action: "INCIDENT_SIMULATED",
        metadata: {
          incidentCode: created.code,
          scenario,
          severity: created.severity,
        },
      });

      return status(201, { item: created });
    },
    {
      body: t.Optional(
        t.Object({
          scenario: t.Optional(
            t.Union([t.Literal("checkout_pool"), t.Literal("notification_retry")]),
          ),
        }),
      ),
    },
  )
  .post(
    "/report",
    async ({ body, request, status, set }) => {
      set.headers["Cache-Control"] = "no-store";
      if (body.title.trim().length < 3 || body.description.trim().length < 5) {
        await trackInvalidReport(request, true);
        return status(422, { error: "Isi judul minimal 3 karakter dan deskripsi minimal 5 karakter." });
      }
      if (request.headers.has("x-webhook-key") || body.testOnly || body.source === "WEBHOOK") {
        const credential = webhookCredential(request);
        if (!credential) {
          await recordFailure({ channel: "webhook", reason: "key", httpStatus: 401 });
          return status(401, { error: "Sertakan kunci di header x-webhook-key." });
        }
        let expectedProject: string | undefined;
        if (request.headers.has("authorization")) {
          const lead = await requireTechLead(request);
          if (!lead.ok) return status(lead.statusCode, { error: lead.error });
          expectedProject = lead.user.projectId;
        }
        const result = await receiveWebhook(credential, body, expectedProject);
        if (!result.ok) {
          const reasons = { 401: "key", 409: "conflict", 422: "slug", 429: "limit" } as const;
          await recordFailure({ channel: "webhook", reason: reasons[result.status],
            httpStatus: result.status, projectId: result.projectId ?? expectedProject });
          if (result.status === 429) set.headers["Retry-After"] = "60";
          return status(result.status, { error: result.error });
        }
        if (result.kind === "test") return { testOnly: true as const, serviceSlug: result.serviceSlug };
        if (result.kind === "duplicate") return { duplicate: true as const, item: result.item };
        return status(201, { item: result.item });
      }

      const auth = await requireSession(request);
      if (!auth.ok) return status(auth.statusCode, { error: auth.error });
      const { projectId, id: actorId, role: actorRole } = auth.user;
      const source = "CLIENT_REPORT";
      const created = await createReportedIncident({
        projectId,
        source,
        serviceSlug: body.serviceSlug,
        title: body.title,
        description: body.description,
        stackTrace: body.stackTrace,
        affectedRequests: body.affectedRequests,
      });

      await createAuditLog({
        projectId,
        actorId,
        actorRole,
        incidentId: created.id,
        action: "INCIDENT_REPORTED",
        metadata: {
          incidentCode: created.code,
          source: created.source,
          serviceSlug: body.serviceSlug ?? null,
        },
      });

      return status(201, { item: created });
    },
    {
      body: t.Object({
        source: t.Optional(t.Union([t.Literal("WEBHOOK"), t.Literal("CLIENT_REPORT")])),
        serviceSlug: t.Optional(t.String({ minLength: 1, maxLength: 64 })),
        title: t.String({ minLength: 3, maxLength: 200 }),
        description: t.String({ minLength: 5, maxLength: 4000 }),
        stackTrace: t.Optional(t.String({ maxLength: 12000 })),
        affectedRequests: t.Optional(t.Integer({ minimum: 0, maximum: 2147483647 })),
        testOnly: t.Optional(t.Boolean()),
        eventId: t.Optional(t.String({ pattern: "^[a-zA-Z0-9._:-]{1,128}$" })),
      }),
    },
  )
  .get(
    "/:id",
    async ({ params, request, status }) => {
      const auth = await requireSession(request);
      if (!auth.ok) {
        return status(auth.statusCode, { error: auth.error });
      }

      if (!isValidUuid(params.id)) {
        return status(400, { error: "ID insiden tidak valid." });
      }

      const item = await getIncidentDetail(params.id, auth.user.projectId);
      if (!item) {
        return status(404, { error: "Insiden tidak ditemukan." });
      }

      return { item };
    },
    {
      params: t.Object({
        id: t.String(),
      }),
    },
  )
  .get("/investigation-options", async ({ request, status, set }) => {
    const auth = await requireSession(request);
    if (!auth.ok) return status(auth.statusCode, { error: auth.error });
    set.headers["Cache-Control"] = "private, no-store";
    try {
      return investigationOptions(await loadInvestigationModels());
    } catch {
      await recordFailure({ channel: "ai", reason: "configuration", projectId: auth.user.projectId, httpStatus: 503 });
      return status(503, { error: "Daftar model belum bisa dimuat. Coba lagi." });
    }
  })
  .post(
    "/:id/investigate",
    async ({ params, query, request, status }) => {
      const auth = await requireSession(request);
      if (!auth.ok) {
        return status(auth.statusCode, { error: auth.error });
      }

      if (!isValidUuid(params.id)) {
        return status(400, { error: "ID insiden tidak valid." });
      }

      const existing = await findIncidentSummaryById(params.id, auth.user.projectId);
      if (!existing) {
        return status(404, { error: "Insiden tidak ditemukan." });
      }

      if (existing.status !== "OPEN" && existing.status !== "REJECTED") {
        return status(409, {
          error: `Investigasi hanya dapat dimulai pada status OPEN atau REJECTED (status saat ini: ${existing.status}).`,
        });
      }

      const mode = query.mode === "external" ? "external" : "automatic";
      if (mode === "external" && auth.user.projectId !== LEGACY_PROJECT_ID) {
        return status(403, { error: "Agen eksternal belum tersedia di project ini." });
      }
      const models = mode === "automatic" && query.model
        ? await Promise.resolve(loadInvestigationModels()).catch(() => null)
        : [];
      if (!models) {
        await recordFailure({ channel: "ai", reason: "configuration", projectId: auth.user.projectId,
          incidentId: existing.id, httpStatus: 503 });
        return status(503, { error: "Daftar model belum bisa dimuat. Coba lagi." });
      }
      const selection = resolveInvestigationSelection(mode, query.model, query.effort, models);
      if (!selection.ok) return status(400, { error: selection.error });

      const encoder = new TextEncoder();
      let isClosed = false;
      let keepAlive: ReturnType<typeof setInterval> | undefined;
      const stopKeepAlive = () => {
        clearInterval(keepAlive);
        keepAlive = undefined;
      };

      const stream = new ReadableStream<Uint8Array>({
        cancel() {
          isClosed = true;
          stopKeepAlive();
        },
        async start(controller) {
          const send = (event: InvestigationSseEvent) => {
            if (isClosed) {
              return;
            }
            try {
              controller.enqueue(encoder.encode(formatSseFrame(event)));
            } catch {
              // Klien memutus koneksi SSE; biarkan investigasi tetap tuntas menyimpan hasil ke DB.
              isClosed = true;
              stopKeepAlive();
            }
          };

          keepAlive = setInterval(() => {
            if (isClosed) return;
            try {
              controller.enqueue(encoder.encode(": keep-alive\n\n"));
            } catch {
              isClosed = true;
              stopKeepAlive();
            }
          }, 10_000);

          try {
            await runIncidentInvestigation({
              incidentId: existing.id,
              actor: auth.user,
              onEvent: send,
              external: mode === "external",
              selection: selection.selection,
            });
          } catch {
            await recordFailure({ channel: "ai", reason: "unexpected",
              projectId: auth.user.projectId, incidentId: existing.id });
            send({ type: "error", incidentId: existing.id, message: "Investigasi terhenti. Periksa status insiden." });
          } finally {
            stopKeepAlive();
            if (!isClosed) {
              isClosed = true;
              try {
                controller.close();
              } catch {
                // Stream sudah tertutup oleh runtime saat disconnect.
              }
            }
          }
        },
      });

      return new Response(stream, {
        status: 200,
        headers: {
          "Content-Type": "text/event-stream; charset=utf-8",
          "Cache-Control": "no-cache, no-transform",
          Connection: "keep-alive",
        },
      });
    },
    {
      query: t.Object({
        mode: t.Optional(t.Literal("external")),
        model: t.Optional(t.String({ minLength: 1, maxLength: 64 })),
        effort: t.Optional(t.String({ minLength: 1, maxLength: 12 })),
      }),
      params: t.Object({
        id: t.String(),
      }),
    },
  )
  .get("/:id/external/:taskId", async ({ request, params, status, set }) => {
    const auth = await requireSession(request);
    if (!auth.ok) return status(auth.statusCode, { error: auth.error });
    if (auth.user.projectId !== LEGACY_PROJECT_ID) return status(403, { error: "Integrasi ini belum tersedia di project Anda." });
    const task = await loadExternalTask(params.id, params.taskId);
    if (!task) return status(409, { error: "Tugas sudah tidak aktif. Muat ulang insiden." });
    const source = await currentSnapshot(task);
    if ("error" in source) return status(409, { error: source.error });
    set.headers["Cache-Control"] = "private, no-store";
    return { markdown: buildTaskMarkdown(task, source.snapshot) };
  }, { params: taskParams })
  .post("/:id/external/:taskId/import", async ({ request, params, body, status }) => {
    const auth = await requireSession(request);
    if (!auth.ok) return status(auth.statusCode, { error: auth.error });
    if (auth.user.projectId !== LEGACY_PROJECT_ID) return status(403, { error: "Integrasi ini belum tersedia di project Anda." });
    const result = await importExternalResult(params.id, params.taskId, body.result, auth.user);
    if (!result.ok) return status(result.status, { error: result.error });
    return { approvalRequestId: result.approvalRequestId };
  }, {
    params: taskParams,
    body: t.Object({ result: t.String({ minLength: 1, maxLength: 256 * 1024 }) }),
  })
  .post("/:id/external/:taskId/cancel", async ({ request, params, status }) => {
    const auth = await requireSession(request);
    if (!auth.ok) return status(auth.statusCode, { error: auth.error });
    if (auth.user.projectId !== LEGACY_PROJECT_ID) return status(403, { error: "Integrasi ini belum tersedia di project Anda." });
    const cancelled = await cancelExternalTask(params.id, params.taskId, auth.user);
    if (!cancelled) return status(409, { error: "Tugas sudah tidak aktif. Muat ulang insiden." });
    return { cancelled };
  }, { params: taskParams })
  .post(
    "/:id/escalate",
    async ({ params, body, request, status }) => {
      const auth = await requireSession(request);
      if (!auth.ok) {
        return status(auth.statusCode, { error: auth.error });
      }

      if (!isValidUuid(params.id)) {
        return status(400, { error: "ID insiden tidak valid." });
      }

      const result = await escalateIncident({
        incidentId: params.id,
        reason: body.reason,
        actor: auth.user,
      });

      if (!result.ok) {
        return status(result.statusCode, { error: result.error });
      }

      return {
        item: result.item,
        alertEmail: result.alertEmail,
      };
    },
    {
      params: t.Object({
        id: t.String(),
      }),
      body: t.Object({
        reason: t.String({ minLength: 3, maxLength: 500 }),
      }),
    },
  )
  .post(
    "/:id/verify-recovery",
    async ({ params, request, status }) => {
      const auth = await requireSession(request);
      if (!auth.ok) {
        return status(auth.statusCode, { error: auth.error });
      }
      if (!isValidUuid(params.id)) {
        return status(400, { error: "Invalid incident ID." });
      }

      if (auth.user.projectId !== LEGACY_PROJECT_ID) return status(403, { error: "Integrasi ini belum tersedia di project Anda." });
      const result = await verifyIncidentRecovery({
        incidentId: params.id,
        actor: auth.user,
      });
      if (!result.ok) {
        return status(result.statusCode, { error: result.error });
      }
      return { item: result.item, recoveryCheck: result.recoveryCheck };
    },
    { params: t.Object({ id: t.String() }) },
  )
  .post(
    "/:id/resolve",
    async ({ params, body, request, status }) => {
      const auth = await requireTechLead(request);
      if (!auth.ok) {
        return status(auth.statusCode, { error: auth.error });
      }

      if (!isValidUuid(params.id)) {
        return status(400, { error: "ID insiden tidak valid." });
      }

      const result = await resolveMitigatedIncident({
        incidentId: params.id,
        saveAsRunbook: body?.saveAsRunbook,
        runbookTitle: body?.runbookTitle,
        preventionNotes: body?.preventionNotes,
        confirmUnverified: body?.confirmUnverified,
        actor: auth.user,
        overrideReason: body?.overrideReason,
      });

      if (!result.ok) {
        return status(result.statusCode, { error: result.error });
      }

      return {
        item: result.incident,
        statusUpdate: result.statusUpdate,
        runbook: result.runbook,
        serviceRestoredToOperational: result.serviceRestoredToOperational,
        remainingActiveIncidents: result.remainingActiveIncidents,
        confirmedUnverified: result.confirmedUnverified,
      };
    },
    {
      params: t.Object({
        id: t.String(),
      }),
      body: t.Optional(
        t.Object({
          saveAsRunbook: t.Optional(t.Boolean()),
          runbookTitle: t.Optional(t.String({ minLength: 3, maxLength: 180 })),
          preventionNotes: t.Optional(t.String({ maxLength: 2000 })),
          confirmUnverified: t.Optional(t.Boolean()),
          overrideReason: t.Optional(t.String({ maxLength: 1000 })),
        }),
      ),
    },
  );
