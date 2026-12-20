import { Elysia, t } from "elysia";
import {
  MAX_DRAFT_BODY_LENGTH,
  MAX_DRAFT_TITLE_LENGTH,
  MAX_REPO_PATH_LENGTH,
  MAX_TEST_FILE_BYTES,
  MAX_UPDATED_FILE_BYTES,
} from "../../lib/pr-draft";
import { isValidUuid } from "../../lib/validation";
import { requireSession, requireTechLead } from "../auth/guard";
import {
  approveAndExecuteRequest,
  listApprovals,
  rejectApprovalRequest,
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

    const items = await listApprovals();
    return { items };
  })
  .post(
    "/:id/approve",
    async ({ params, body, request, status }) => {
      const auth = await requireTechLead(request);
      if (!auth.ok) {
        return status(auth.statusCode, { error: auth.error });
      }

      if (!isValidUuid(params.id)) {
        return status(400, { error: "ID permintaan persetujuan tidak valid." });
      }

      const result = await approveAndExecuteRequest(
        params.id,
        { id: auth.user.id, role: auth.user.role },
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
        { id: auth.user.id, role: auth.user.role },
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
