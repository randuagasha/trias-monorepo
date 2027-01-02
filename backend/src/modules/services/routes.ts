import { Elysia, t } from "elysia";
import { isValidUuid } from "../../lib/validation";
import { createAuditLog } from "../audit-logs/service";
import { requireSession, requireTechLead } from "../auth/guard";
import { createService, findServiceBySlug, listServices, setServiceArchive, updateService } from "./service";

const criticalitySchema = t.Union([
  t.Literal("P0"),
  t.Literal("P1"),
  t.Literal("P2"),
  t.Literal("P3"),
]);

const healthStatusSchema = t.Union([
  t.Literal("OPERATIONAL"),
  t.Literal("DEGRADED"),
  t.Literal("OUTAGE"),
]);

export const servicesRoutes = new Elysia({ name: "services", prefix: "/services" })
  .get("/", async ({ request, status }) => {
    const auth = await requireSession(request);
    if (!auth.ok) {
      return status(auth.statusCode, { error: auth.error });
    }

    const items = await listServices(auth.user.projectId);
    return { items };
  })
  .get("/archived", async ({ request, status }) => {
    const auth = await requireTechLead(request);
    if (!auth.ok) return status(auth.statusCode, { error: auth.error });
    return { items: await listServices(auth.user.projectId, true) };
  })
  .patch("/:id/archive", async ({ params, request, body, status }) => {
    const auth = await requireTechLead(request);
    if (!auth.ok) return status(auth.statusCode, { error: auth.error });
    if (!isValidUuid(params.id)) return status(400, { error: "ID layanan tidak valid." });
    const result = await setServiceArchive(auth.user, params.id, body.archived);
    if (!result.ok) return status(result.status, { error: result.error });
    return { item: result.item };
  }, { body: t.Object({ archived: t.Boolean() }) })
  .post(
    "/",
    async ({ body, request, status }) => {
      const auth = await requireTechLead(request);
      if (!auth.ok) {
        return status(auth.statusCode, { error: auth.error });
      }

      const normalizedSlug = body.slug.trim().toLowerCase();
      const existing = await findServiceBySlug(auth.user.projectId, normalizedSlug);
      if (existing) {
        return status(409, {
          error: existing.archivedAt
            ? "Slug ini ada di arsip. Pulihkan layanan untuk menggunakannya lagi."
            : `Layanan dengan slug "${normalizedSlug}" sudah terdaftar.`,
        });
      }

      const created = await createService(auth.user.projectId, body);
      await createAuditLog({
        projectId: auth.user.projectId,
        actorId: auth.user.id,
        actorRole: auth.user.role,
        action: "SERVICE_CREATED",
        metadata: {
          serviceId: created.id,
          slug: created.slug,
          criticality: created.criticality,
        },
      });

      return status(201, { item: created });
    },
    {
      body: t.Object({
        slug: t.String({ minLength: 2, maxLength: 64 }),
        name: t.String({ minLength: 2, maxLength: 100 }),
        endpointPath: t.String({ minLength: 1, maxLength: 160 }),
        criticality: criticalitySchema,
        healthStatus: t.Optional(healthStatusSchema),
        description: t.String({ minLength: 2, maxLength: 500 }),
      }),
    },
  )
  .patch(
    "/:id",
    async ({ params, body, request, status }) => {
      const auth = await requireTechLead(request);
      if (!auth.ok) {
        return status(auth.statusCode, { error: auth.error });
      }

      if (!isValidUuid(params.id)) {
        return status(400, { error: "ID layanan tidak valid." });
      }

      const updated = await updateService(auth.user.projectId, params.id, body);
      if (!updated) {
        return status(404, { error: "Layanan tidak ditemukan." });
      }

      await createAuditLog({
        projectId: auth.user.projectId,
        actorId: auth.user.id,
        actorRole: auth.user.role,
        action: "SERVICE_UPDATED",
        metadata: {
          serviceId: updated.id,
          slug: updated.slug,
          changes: body,
        },
      });

      return { item: updated };
    },
    {
      params: t.Object({
        id: t.String(),
      }),
      body: t.Object({
        name: t.Optional(t.String({ minLength: 2, maxLength: 100 })),
        endpointPath: t.Optional(t.String({ minLength: 1, maxLength: 160 })),
        criticality: t.Optional(criticalitySchema),
        healthStatus: t.Optional(healthStatusSchema),
        description: t.Optional(t.String({ minLength: 2, maxLength: 500 })),
      }),
    },
  );
