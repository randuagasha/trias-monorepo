import { and, count, desc, eq, gt, isNull, sql } from "drizzle-orm";
import { getDatabase } from "../../db";
import { auditLogs, incidents, projects, services } from "../../db/schema";
import { hashSessionToken } from "../../lib/crypto";
import { LEGACY_PROJECT_ID } from "../../lib/project";
import type { webhookCredential } from "../auth/guard";
import { insertReport, type CreateIncidentReportInput } from "./service";

type Credential = NonNullable<ReturnType<typeof webhookCredential>>;
type Report = Omit<CreateIncidentReportInput, "projectId" | "source"> & {
  testOnly?: boolean;
  eventId?: string;
};

// Keep evidence for previous keys in the audit trail without counting it as a new connection.
function keyTag(hash: string) {
  return hashSessionToken("webhook-version:" + hash).slice(0, 16);
}

function fail(status: 401 | 422 | 429 | 409, error: string, projectId?: string) {
  return { ok: false as const, status, error, projectId };
}

export async function identifyWebhook(credential: Credential) {
  if (credential.legacy) return LEGACY_PROJECT_ID;
  const [project] = await getDatabase().db.select({ id: projects.id }).from(projects)
    .where(eq(projects.webhookHash, credential.hash));
  return project?.id;
}

export async function receiveWebhook(credential: Credential, body: Report, expectedProject?: string) {
  const { db } = getDatabase();
  return db.transaction(async (tx) => {
    // Serialize intake and key changes per project, including across serverless instances.
    const [project] = await tx.select({ id: projects.id }).from(projects)
      .where(credential.legacy ? eq(projects.id, LEGACY_PROJECT_ID) : eq(projects.webhookHash, credential.hash))
      .for("update");
    if (!project || (expectedProject && (credential.legacy || project.id !== expectedProject))) {
      return fail(401, "Kunci webhook tidak cocok dengan project atau sudah diganti.");
    }
    const projectId = project.id;
    const slug = body.serviceSlug?.trim().toLowerCase();
    if (!slug) return fail(422, "Isi serviceSlug sesuai layanan di Tim & Project.", projectId);
    const [service] = await tx.select().from(services)
      .where(and(eq(services.projectId, projectId), eq(services.slug, slug))).for("share");
    if (!service) return fail(422, "serviceSlug belum terdaftar di project ini. Periksa slug dan kunci webhook.", projectId);
    if (service.archivedAt) return fail(422, "Layanan sudah diarsipkan. Hubungi Tech Lead.", projectId);
    const tag = credential.legacy ? "legacy" : keyTag(credential.hash);
    const metadata = { serviceSlug: slug, keyVersion: tag };
    const audit = { projectId, actorRole: "WEBHOOK", createdAt: sql`clock_timestamp()` };
    const event = body.eventId && !body.testOnly
      ? hashSessionToken(JSON.stringify([service.id, body.eventId])) : null;
    const payload = event ? hashSessionToken(JSON.stringify([
      body.title, body.description, body.stackTrace, body.affectedRequests,
    ])) : null;

    if (event) {
      const [previous] = await tx.select({
        id: incidents.id, code: incidents.code, metadata: auditLogs.metadata,
      }).from(auditLogs).innerJoin(incidents, eq(incidents.id, auditLogs.incidentId))
        .where(and(eq(auditLogs.projectId, projectId), eq(incidents.projectId, projectId),
          eq(auditLogs.action, "INCIDENT_REPORTED"), sql`${auditLogs.metadata}->>'event' = ${event}`))
        .limit(1);
      if (previous) {
        if (previous.metadata?.payload !== payload) return fail(409, "eventId sudah dipakai untuk laporan berbeda.", projectId);
        return { ok: true as const, kind: "duplicate" as const, item: { id: previous.id, code: previous.code } };
      }
    }

    const configured = Number(process.env.WEBHOOK_MAX_PER_MIN);
    const limit = Number.isSafeInteger(configured) && configured > 0 ? configured : 120;
    const [recent] = await tx.select({ total: count() }).from(auditLogs).where(and(
      eq(auditLogs.projectId, projectId), eq(auditLogs.actorRole, "WEBHOOK"),
      gt(auditLogs.createdAt, sql`now() - interval '1 minute'`),
    ));
    if (recent.total >= limit) return fail(429, "Batas webhook project tercapai. Coba lagi dalam satu menit.", projectId);

    if (body.testOnly) {
      const action = expectedProject ? "WEBHOOK_TESTED" : "WEBHOOK_EXTERNAL_TESTED";
      await tx.insert(auditLogs).values({ ...audit, action, metadata });
      return { ok: true as const, kind: "test" as const, serviceSlug: slug };
    }
    const item = await insertReport(tx, { ...body, source: "WEBHOOK", projectId }, service);
    await tx.insert(auditLogs).values({
      ...audit, action: "INCIDENT_REPORTED", incidentId: item.id,
      metadata: { ...metadata, incidentCode: item.code, source: item.source, ...(event && { event, payload }) },
    });
    return { ok: true as const, kind: "created" as const, item };
  });
}

export async function connectionStatus(projectId: string, serviceId: string) {
  const { db } = getDatabase();
  const [service] = await db.select({ slug: services.slug, hash: projects.webhookHash })
    .from(services).innerJoin(projects, eq(projects.id, services.projectId))
    .where(and(eq(services.projectId, projectId), eq(services.id, serviceId), isNull(services.archivedAt)));
  if (!service) return null;
  if (!service.hash) return { hasKey: false, testedAt: null, externalTestedAt: null, report: null };
  const scope = and(eq(auditLogs.projectId, projectId), eq(auditLogs.actorRole, "WEBHOOK"),
    sql`${auditLogs.metadata}->>'serviceSlug' = ${service.slug}`,
    sql`${auditLogs.metadata}->>'keyVersion' = ${keyTag(service.hash)}`);
  const [[test], [external], [report]] = await Promise.all([
    db.select({ at: auditLogs.createdAt }).from(auditLogs)
      .where(and(scope, eq(auditLogs.action, "WEBHOOK_TESTED"))).orderBy(desc(auditLogs.createdAt)).limit(1),
    db.select({ at: auditLogs.createdAt }).from(auditLogs)
      .where(and(scope, eq(auditLogs.action, "WEBHOOK_EXTERNAL_TESTED"))).orderBy(desc(auditLogs.createdAt)).limit(1),
    db.select({ id: incidents.id, code: incidents.code, at: auditLogs.createdAt })
      .from(auditLogs).innerJoin(incidents, eq(auditLogs.incidentId, incidents.id))
      .where(and(scope, eq(incidents.projectId, projectId), eq(incidents.serviceId, serviceId),
        eq(auditLogs.action, "INCIDENT_REPORTED"))).orderBy(desc(auditLogs.createdAt)).limit(1),
  ]);
  return { hasKey: true, testedAt: test?.at ?? null, externalTestedAt: external?.at ?? null, report: report ?? null };
}
