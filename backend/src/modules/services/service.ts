import { asc, eq } from "drizzle-orm";
import { getDatabase } from "../../db";
import { services } from "../../db/schema";
import type { IncidentSeverity, ServiceHealthStatus } from "../../types/incident";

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

export async function listServices() {
  const { db } = getDatabase();
  return db
    .select()
    .from(services)
    .orderBy(asc(services.criticality), asc(services.name));
}

export async function findServiceBySlug(slug: string) {
  const { db } = getDatabase();
  const [row] = await db.select().from(services).where(eq(services.slug, slug)).limit(1);
  return row ?? null;
}

export async function createService(input: CreateServiceInput) {
  const { db } = getDatabase();
  const [created] = await db
    .insert(services)
    .values({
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

export async function updateService(id: string, input: UpdateServiceInput) {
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
    .where(eq(services.id, id))
    .returning();

  return updated ?? null;
}
