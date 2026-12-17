import { desc, eq } from "drizzle-orm";
import { getDatabase } from "../../db";
import { auditLogs, incidents, users } from "../../db/schema";

export async function listAuditLogs(incidentId?: string) {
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

  if (incidentId) {
    return baseQuery
      .where(eq(auditLogs.incidentId, incidentId))
      .orderBy(desc(auditLogs.createdAt));
  }

  return baseQuery.orderBy(desc(auditLogs.createdAt));
}

export async function createAuditLog(input: {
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
      actorId: input.actorId,
      actorRole: input.actorRole,
      incidentId: input.incidentId ?? null,
      action: input.action,
      metadata: input.metadata ?? {},
    })
    .returning();

  return created;
}
