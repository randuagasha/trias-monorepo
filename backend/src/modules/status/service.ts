import { and, asc, desc, eq, isNull, sql } from "drizzle-orm";
import { getDatabase } from "../../db";
import { approvalRequests, projects, services, statusUpdates } from "../../db/schema";
import { getProjectDisplayName } from "../../lib/project";
import type { ServiceHealthStatus } from "../../types/incident";
import { createAuditLog } from "../audit-logs/service";
import { createReportedIncident } from "../incidents/service";

function computeOverallStatus(
  serviceRows: Array<{ healthStatus: ServiceHealthStatus }>,
): ServiceHealthStatus {
  if (serviceRows.some((item) => item.healthStatus === "OUTAGE")) {
    return "OUTAGE";
  }
  if (serviceRows.some((item) => item.healthStatus === "DEGRADED")) {
    return "DEGRADED";
  }
  return "OPERATIONAL";
}

export async function getPublicStatusSummary(projectId: string) {
  const { db } = getDatabase();

  const [serviceRows, updateRows, [project]] = await Promise.all([
    db
      .select({
        id: services.id,
        slug: services.slug,
        name: services.name,
        endpointPath: services.endpointPath,
        criticality: services.criticality,
        healthStatus: services.healthStatus,
        description: services.description,
        updatedAt: services.updatedAt,
      })
      .from(services)
      .where(and(eq(services.projectId, projectId), isNull(services.archivedAt)))
      .orderBy(asc(services.criticality), asc(services.name)),
    db
      .select({
        id: statusUpdates.id,
        incidentId: statusUpdates.incidentId,
        serviceId: statusUpdates.serviceId,
        serviceSlug: services.slug,
        serviceName: services.name,
        title: statusUpdates.title,
        message: statusUpdates.message,
        state: statusUpdates.state,
        causeConfirmed: sql<boolean>`exists (
          select 1 from ${approvalRequests}
          where ${approvalRequests.incidentId} = ${statusUpdates.incidentId}
            and ${approvalRequests.externalRefs}->>'statusUpdateId' = ${statusUpdates.id}::text
            and ${approvalRequests.externalRefs}->>'statusPageState' = 'IDENTIFIED'
        )`,
        publishedAt: statusUpdates.publishedAt,
      })
      .from(statusUpdates)
      .leftJoin(services, eq(statusUpdates.serviceId, services.id))
      .where(and(eq(statusUpdates.projectId, projectId), eq(statusUpdates.isPublic, true)))
      .orderBy(desc(statusUpdates.publishedAt))
      .limit(25),
    db.select({ name: projects.name }).from(projects).where(eq(projects.id, projectId)),
  ]);

  if (!project) return null;
  return {
    projectName: getProjectDisplayName(projectId, project.name),
    overallStatus: computeOverallStatus(serviceRows),
    updatedAt: new Date().toISOString(),
    services: serviceRows,
    updates: updateRows,
  };
}

export async function submitPublicStatusReport(input: {
  projectId: string;
  reporterName: string;
  serviceSlug?: string;
  title: string;
  description: string;
}) {
  const created = await createReportedIncident({
    projectId: input.projectId,
    source: "CLIENT_REPORT",
    serviceSlug: input.serviceSlug,
    title: input.title,
    description: `Dilaporkan oleh ${input.reporterName.trim()}: ${input.description.trim()}`,
  });

  if (!created) return null;

  await createAuditLog({
    projectId: input.projectId,
    actorId: null,
    actorRole: "PUBLIC_CLIENT",
    incidentId: created.id,
    action: "PUBLIC_CLIENT_REPORT_SUBMITTED",
    metadata: {
      incidentCode: created.code,
      reporterName: input.reporterName.trim(),
      serviceSlug: input.serviceSlug?.trim() || null,
    },
  });

  return {
    status: "received" as const,
    incidentCode: created.code,
  };
}
