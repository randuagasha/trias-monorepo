import { Elysia, t } from "elysia";
import { isValidUuid } from "../../lib/validation";
import { isEmailConfigured } from "../../integrations/email";
import { recoveryOrigin } from "../auth/recovery";
import { integrationSummary } from "./monitoring";
import { requireSession, requireTechLead } from "../auth/guard";
import { countArchivedRunbooks, listAuditLogs } from "./service";

export const auditLogsRoutes = new Elysia({ name: "audit-logs", prefix: "/audit-logs" }).get(
  "/",
  async ({ query, request, status }) => {
    const auth = await requireSession(request);
    if (!auth.ok) {
      return status(auth.statusCode, { error: auth.error });
    }

    if (query.incidentId && !isValidUuid(query.incidentId)) {
      return status(400, { error: "Parameter incidentId tidak valid." });
    }

    const items = await listAuditLogs(auth.user.projectId, query.incidentId);
    return { items, archivedRunbooks: countArchivedRunbooks(items) };
  },
  {
    query: t.Object({
      incidentId: t.Optional(t.String()),
    }),
  },
).get("/integrations", async ({ request, status }) => {
  const auth = await requireTechLead(request);
  if (!auth.ok) return status(auth.statusCode, { error: auth.error });
  return {
    ...await integrationSummary(auth.user.projectId),
    recoveryConfigured: Boolean(recoveryOrigin()) && isEmailConfigured(),
  };
});
