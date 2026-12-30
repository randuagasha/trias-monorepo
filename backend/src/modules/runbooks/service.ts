import { and, desc, eq, ilike, or } from "drizzle-orm";
import { getDatabase } from "../../db";
import { incidents, runbooks, services } from "../../db/schema";

export async function listRunbooks(projectId: string, searchQuery?: string) {
  const { db } = getDatabase();
  const keyword = searchQuery?.trim();

  const baseQuery = db
    .select({
      id: runbooks.id,
      title: runbooks.title,
      serviceId: runbooks.serviceId,
      serviceSlug: services.slug,
      serviceName: services.name,
      symptomPattern: runbooks.symptomPattern,
      rootCauseSummary: runbooks.rootCauseSummary,
      resolutionSteps: runbooks.resolutionSteps,
      sourceIncidentId: runbooks.sourceIncidentId,
      sourceIncidentCode: incidents.code,
      createdAt: runbooks.createdAt,
    })
    .from(runbooks)
    .leftJoin(services, eq(runbooks.serviceId, services.id))
    .leftJoin(incidents, eq(runbooks.sourceIncidentId, incidents.id));

  if (keyword) {
    const pattern = `%${keyword}%`;
    return baseQuery
      .where(and(eq(runbooks.projectId, projectId),
        or(
          ilike(runbooks.title, pattern),
          ilike(runbooks.symptomPattern, pattern),
          ilike(runbooks.rootCauseSummary, pattern),
          ilike(runbooks.resolutionSteps, pattern),
        ),
      ))
      .orderBy(desc(runbooks.createdAt));
  }

  return baseQuery.where(eq(runbooks.projectId, projectId)).orderBy(desc(runbooks.createdAt));
}
