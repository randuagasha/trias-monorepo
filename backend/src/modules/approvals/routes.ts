import { Elysia, t } from "elysia";
import {
  MAX_DRAFT_BODY_LENGTH,
  MAX_DRAFT_TITLE_LENGTH,
  MAX_REPO_PATH_LENGTH,
  MAX_TEST_FILE_BYTES,
  MAX_UPDATED_FILE_BYTES,
} from "../../lib/pr-draft";
import { enforceRateLimit } from "../../lib/rate-limit";
import { isValidUuid } from "../../lib/validation";
import { requireManagedSession, requireSession, requireTechLead } from "../auth/guard";
import {
  approveAndExecuteRequest,
  listApprovals,
  readDraftBase,
  readPricingCheck,
  rejectApprovalRequest,
  requiresManagedIntegration,
} from "./service";

const actionsConfigSchema = t.Object({
  createGithubIssue: t.Boolean(),
  updateStatusPage: t.Boolean(),
  sendClientEmail: t.Boolean(),
  createDraftPr: t.Optional(t.Boolean()),
});

const prDraftSchema = t.Object({
  title: t.String({ minLength: 1, maxLength: MAX_DRAFT_TITLE_LENGTH }),
  body: t.String({ minLength: 1, maxLength: MAX_DRAFT_BODY_LENGTH }),
  targetFilePath: t.String({ minLength: 1, maxLength: MAX_REPO_PATH_LENGTH }),
  updatedFileContent: t.String({ minLength: 1, maxLength: MAX_UPDATED_FILE_BYTES }),
  testFilePath: t.String({ minLength: 1, maxLength: MAX_REPO_PATH_LENGTH }),
  testFileContent: t.String({ minLength: 1, maxLength: MAX_TEST_FILE_BYTES }),
});

export const approvalsRoutes = new Elysia({ name: "approvals", prefix: "/approvals" })
  .get("/", async ({ request, status }) => {
    const auth = await requireSession(request);
    if (!auth.ok) {
      return status(auth.statusCode, { error: auth.error });
    }

    const items = await listApprovals(auth.user.projectId);
    return { items };
  })
  .get("/:id/draft-base", async ({ params, request, status, set }) => {
    const auth = await requireManagedSession(request);
    if (!auth.ok) return status(auth.statusCode, { error: auth.error });
    if (!isValidUuid(params.id)) return status(400, { error: "ID persetujuan tidak valid." });
    const limited = await enforceRateLimit("approvals:draft-base", request, set);
    if (limited) return limited;
    try {
      const base = await readDraftBase(params.id);
      if (!base) return status(404, { error: "Versi asli file saat investigasi tidak tersedia." });
      return { base };
    } catch {
      return status(502, { error: "Gagal memuat file asli untuk perbandingan. Coba lagi." });
    }
  }, { params: t.Object({ id: t.String() }) })
  .get("/:id/pricing-check", async ({ params, request, status, set }) => {
    const auth = await requireManagedSession(request);
    if (!auth.ok) return status(auth.statusCode, { error: auth.error });
    if (!isValidUuid(params.id)) return status(400, { error: "ID persetujuan tidak valid." });

    const limited = await enforceRateLimit("approvals:pricing-check", request, set);
    if (limited) return limited;

    try {
      const check = await readPricingCheck(params.id);
      if (!check) return status(404, { error: "No matching Checkout Pricing PR found." });
      return { check };
    } catch (error) {
      const code = error instanceof Error && "status" in error ? error.status : undefined;
      if (code === 403 || code === 401) {
        return status(502, { error: "Check GitHub permissions for Pull requests and Actions (read)." });
      }
      return status(502, { error: "Could not refresh GitHub Actions. Please retry." });
    }
  }, { params: t.Object({ id: t.String() }) })
  .post(
    "/:id/approve",
    async ({ params, body, request, status }) => {
      const auth = await requireTechLead(request);
      if (!auth.ok) {
        return status(auth.statusCode, { error: auth.error });
      }

      if (!auth.user.hasManagedIntegrations && requiresManagedIntegration(body?.actionsConfig)) {
        return status(403, { error: "GitHub dan email belum terhubung ke project ini." });
      }
      if (!isValidUuid(params.id)) {
        return status(400, { error: "ID permintaan persetujuan tidak valid." });
      }

      const result = await approveAndExecuteRequest(
        params.id,
        auth.user,
        body ?? {},
      );

      if (!result.ok) {
        if ("actionErrors" in result) {
          return status(result.statusCode, {
            error: result.error,
            actionErrors: result.actionErrors,
          });
        }
        return status(result.statusCode, { error: result.error });
      }

      return {
        item: result.item,
        incidentStatus: result.incidentStatus,
        externalRefs: result.externalRefs,
        actionErrors: result.actionErrors,
      };
    },
    {
      params: t.Object({
        id: t.String(),
      }),
      body: t.Optional(
        t.Object({
          actionsConfig: t.Optional(actionsConfigSchema),
          prDraft: t.Optional(prDraftSchema),
          githubIssueTitle: t.Optional(t.String({ minLength: 3, maxLength: 240 })),
          githubIssueBody: t.Optional(t.String({ minLength: 5, maxLength: 10000 })),
          statusPageState: t.Optional(t.Union([
            t.Literal("INVESTIGATING"), t.Literal("IDENTIFIED"), t.Literal("MONITORING"),
          ])),
          targetHealth: t.Optional(t.Union([t.Literal("OUTAGE"), t.Literal("DEGRADED")])),
          statusPageDraft: t.Optional(t.String({ minLength: 5, maxLength: 2000 })),
          clientEmailDraft: t.Optional(t.String({ minLength: 5, maxLength: 5000 })),
          clientEmailRecipient: t.Optional(t.String({ format: "email" })),
        }),
      ),
    },
  )
  .post(
    "/:id/reject",
    async ({ params, body, request, status }) => {
      const auth = await requireTechLead(request);
      if (!auth.ok) {
        return status(auth.statusCode, { error: auth.error });
      }

      if (!isValidUuid(params.id)) {
        return status(400, { error: "ID permintaan persetujuan tidak valid." });
      }

      const result = await rejectApprovalRequest(
        params.id,
        auth.user,
        body.rejectionReason,
      );

      if (!result.ok) {
        return status(result.statusCode, { error: result.error });
      }

      return {
        item: result.item,
        incidentStatus: result.incidentStatus,
      };
    },
    {
      params: t.Object({
        id: t.String(),
      }),
      body: t.Object({
        rejectionReason: t.String({ minLength: 3, maxLength: 1000 }),
      }),
    },
  );
