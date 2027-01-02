import { and, asc, eq, isNotNull, isNull, notInArray } from "drizzle-orm";
import { getDatabase } from "../../db";
import { auditLogs, incidents, services } from "../../db/schema";
import type { AuthenticatedUser } from "../auth/service";
import type { IncidentSeverity, PublicationHealth, ServiceHealthStatus } from "../../types/incident";

export function suggestPublicationHealth(severity: IncidentSeverity, current: ServiceHealthStatus): PublicationHealth {
  return severity === "P0" || current === "OUTAGE" ? "OUTAGE" : "DEGRADED";
}

export interface CreateServiceInput {
  slug: string;
  name: string;
  endpointPath: string;
  criticality: IncidentSeverity;
  healthStatus?: ServiceHealthStatus;
  description: string;
}

export interface UpdateServiceInput {
  name?: string;
  endpointPath?: string;
  criticality?: IncidentSeverity;
  healthStatus?: ServiceHealthStatus;
  description?: string;
}

export async function listServices(projectId: string, archived = false) {
  const { db } = getDatabase();
  return db
    .select()
    .from(services)
    .where(and(
      eq(services.projectId, projectId),
      archived ? isNotNull(services.archivedAt) : isNull(services.archivedAt),
    ))
    .orderBy(asc(services.criticality), asc(services.name));
}

export async function findServiceBySlug(projectId: string, slug: string) {
  const { db } = getDatabase();
  const [row] = await db.select().from(services).where(and(eq(services.projectId, projectId), eq(services.slug, slug))).limit(1);
  return row ?? null;
}

export async function createService(projectId: string, input: CreateServiceInput) {
  const { db } = getDatabase();
  const [created] = await db
    .insert(services)
    .values({
      projectId,
      slug: input.slug.trim().toLowerCase(),
      name: input.name.trim(),
      endpointPath: input.endpointPath.trim(),
      criticality: input.criticality,
      healthStatus: input.healthStatus ?? "OPERATIONAL",
      description: input.description.trim(),
      updatedAt: new Date(),
    })
    .returning();

  return created;
}

export async function updateService(projectId: string, id: string, input: UpdateServiceInput) {
  const { db } = getDatabase();

  const patch: Partial<typeof services.$inferInsert> = {
    updatedAt: new Date(),
  };

  if (input.name !== undefined) patch.name = input.name.trim();
  if (input.endpointPath !== undefined) patch.endpointPath = input.endpointPath.trim();
  if (input.criticality !== undefined) patch.criticality = input.criticality;
  if (input.healthStatus !== undefined) patch.healthStatus = input.healthStatus;
  if (input.description !== undefined) patch.description = input.description.trim();

  const [updated] = await db
    .update(services)
    .set(patch)
    .where(and(eq(services.projectId, projectId), eq(services.id, id), isNull(services.archivedAt)))
    .returning();

  return updated ?? null;
}

export async function setServiceArchive(
  actor: AuthenticatedUser,
  id: string,
  archived: boolean,
) {
  if (actor.role !== "TECH_LEAD") return { ok: false, status: 403, error: "Khusus Tech Lead." } as const;
  const { db } = getDatabase();
  return db.transaction(async (tx) => {
    const scope = and(eq(services.id, id), eq(services.projectId, actor.projectId));
    const [service] = await tx.select().from(services).where(scope).for("update");
    if (!service) return { ok: false, status: 404, error: "Layanan tidak ditemukan." } as const;
    if (Boolean(service.archivedAt) === archived) return { ok: true, item: service } as const;

    if (archived) {
      const [active] = await tx.select({ code: incidents.code }).from(incidents).where(and(
        eq(incidents.projectId, actor.projectId),
        eq(incidents.serviceId, id),
        notInArray(incidents.status, ["REJECTED", "RESOLVED"]),
      )).limit(1);
      if (active) {
        return { ok: false, status: 409, error: `Selesaikan insiden aktif seperti ${active.code} sebelum mengarsipkan layanan.` } as const;
      }
    }

    const now = new Date();
    const [item] = await tx.update(services).set({
      archivedAt: archived ? now : null, updatedAt: now,
    }).where(scope).returning();
    await tx.insert(auditLogs).values({
      projectId: actor.projectId, actorId: actor.id, actorRole: actor.role,
      action: archived ? "SERVICE_ARCHIVED" : "SERVICE_RESTORED",
      metadata: { serviceId: id, slug: service.slug },
    });
    return { ok: true, item } as const;
  });
}
