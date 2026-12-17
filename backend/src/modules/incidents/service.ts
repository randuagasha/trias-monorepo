import { and, asc, desc, eq, type SQL } from "drizzle-orm";
import { getDatabase } from "../../db";
import { agentSteps, approvalRequests, incidents, services } from "../../db/schema";
import type { IncidentSeverity, IncidentStatus } from "../../types/incident";

export interface IncidentListFilter {
  status?: IncidentStatus;
  severity?: IncidentSeverity;
}

export async function listIncidents(filter: IncidentListFilter) {
  const { db } = getDatabase();
  const conditions: SQL[] = [];

  if (filter.status) {
    conditions.push(eq(incidents.status, filter.status));
  }
  if (filter.severity) {
    conditions.push(eq(incidents.severity, filter.severity));
  }

  const baseQuery = db
    .select({
      id: incidents.id,
      code: incidents.code,
      source: incidents.source,
      title: incidents.title,
      description: incidents.description,
      serviceId: incidents.serviceId,
      status: incidents.status,
      severity: incidents.severity,
      commitSha: incidents.commitSha,
      confidence: incidents.confidence,
      affectedRequests: incidents.affectedRequests,
      createdAt: incidents.createdAt,
      updatedAt: incidents.updatedAt,
      service: {
        id: services.id,
        slug: services.slug,
        name: services.name,
        criticality: services.criticality,
        healthStatus: services.healthStatus,
      },
    })
    .from(incidents)
    .leftJoin(services, eq(incidents.serviceId, services.id));

  const rows =
    conditions.length > 0
      ? await baseQuery.where(and(...conditions)).orderBy(desc(incidents.createdAt))
      : await baseQuery.orderBy(desc(incidents.createdAt));

  return rows.map((row) => ({
    ...row,
    service: row.service?.id ? row.service : null,
  }));
}

export async function getIncidentDetail(id: string) {
  const { db } = getDatabase();

  const [incidentRow] = await db
    .select({
      incident: incidents,
      service: services,
    })
    .from(incidents)
    .leftJoin(services, eq(incidents.serviceId, services.id))
    .where(eq(incidents.id, id))
    .limit(1);

  if (!incidentRow) {
    return null;
  }

  const [steps, approvals] = await Promise.all([
    db
      .select()
      .from(agentSteps)
      .where(eq(agentSteps.incidentId, id))
      .orderBy(asc(agentSteps.stepOrder), asc(agentSteps.createdAt)),
    db
      .select()
      .from(approvalRequests)
      .where(eq(approvalRequests.incidentId, id))
      .orderBy(desc(approvalRequests.createdAt)),
  ]);

  return {
    ...incidentRow.incident,
    service: incidentRow.service ?? null,
    agentSteps: steps,
    approvalRequests: approvals,
  };
}
