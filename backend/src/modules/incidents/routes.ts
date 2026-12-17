import { Elysia, t } from "elysia";
import { isValidUuid } from "../../lib/validation";
import { requireSession } from "../auth/guard";
import { getIncidentDetail, listIncidents } from "./service";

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

export const incidentsRoutes = new Elysia({ name: "incidents", prefix: "/incidents" })
  .get(
    "/",
    async ({ query, request, status }) => {
      const auth = await requireSession(request);
      if (!auth.ok) {
        return status(auth.statusCode, { error: auth.error });
      }

      const items = await listIncidents({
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

      const item = await getIncidentDetail(params.id);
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
  );
