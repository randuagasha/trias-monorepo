import { asc, desc, eq } from "drizzle-orm";
import { getDatabase } from "../../db";
import { services, statusUpdates } from "../../db/schema";
import type { ServiceHealthStatus } from "../../types/incident";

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

export async function getPublicStatusSummary() {
  const { db } = getDatabase();

  const [serviceRows, updateRows] = await Promise.all([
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
        publishedAt: statusUpdates.publishedAt,
      })
      .from(statusUpdates)
      .leftJoin(services, eq(statusUpdates.serviceId, services.id))
      .where(eq(statusUpdates.isPublic, true))
      .orderBy(desc(statusUpdates.publishedAt))
      .limit(25),
  ]);

  return {
    overallStatus: computeOverallStatus(serviceRows),
    updatedAt: new Date().toISOString(),
    services: serviceRows,
    updates: updateRows,
  };
}
