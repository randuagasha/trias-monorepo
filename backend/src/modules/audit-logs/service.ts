import { and, desc, eq, ne } from "drizzle-orm";
import { getDatabase } from "../../db";
import { auditLogs, incidents, users } from "../../db/schema";

export async function listAuditLogs(projectId: string, incidentId?: string) {
  const { db } = getDatabase();

  const baseQuery = db
    .select({
      id: auditLogs.id,
      actorId: auditLogs.actorId,
      actorRole: auditLogs.actorRole,
      actorName: users.name,
      actorEmail: users.email,
      incidentId: auditLogs.incidentId,
      incidentCode: incidents.code,
      action: auditLogs.action,
      metadata: auditLogs.metadata,
      createdAt: auditLogs.createdAt,
    })
    .from(auditLogs)
    .leftJoin(users, eq(auditLogs.actorId, users.id))
    .leftJoin(incidents, eq(auditLogs.incidentId, incidents.id));

  return baseQuery.where(and(
    eq(auditLogs.projectId, projectId), ne(auditLogs.action, "INTEGRATION_FAILED"),
    incidentId ? eq(auditLogs.incidentId, incidentId) : undefined,
  )).orderBy(desc(auditLogs.createdAt));
}

export async function createAuditLog(input: {
  projectId: string;
  actorId: string | null;
  actorRole: string;
  incidentId?: string | null;
  action: string;
  metadata?: Record<string, unknown>;
}) {
  const { db } = getDatabase();

  const [created] = await db
    .insert(auditLogs)
    .values({
      projectId: input.projectId,
      actorId: input.actorId,
      actorRole: input.actorRole,
      incidentId: input.incidentId ?? null,
      action: input.action,
      metadata: input.metadata ?? {},
    })
    .returning();

  return created;
}
