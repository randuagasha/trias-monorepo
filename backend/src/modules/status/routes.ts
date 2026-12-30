import { eq } from "drizzle-orm";
import { getDatabase } from "../../db";
import { projects } from "../../db/schema";
import { LEGACY_PROJECT_ID } from "../../lib/project";
import { Elysia, t } from "elysia";
import { checkRateLimit } from "../../lib/rate-limit";
import { getPublicStatusSummary, submitPublicStatusReport } from "./service";

export const statusRoutes = new Elysia({ name: "status", prefix: "/status" })
  .get("/", async ({ query, status }) => {
    const summary = await getPublicStatusSummary(query.projectId ?? LEGACY_PROJECT_ID);
    return summary ?? status(404, { error: "Project tidak ditemukan." });
  }, { query: t.Object({ projectId: t.Optional(t.String({ format: "uuid" })) }) })
  .post(
    "/report",
    async ({ body, request, set, status }) => {
      const rateLimit = checkRateLimit("status:report", request);
      if (!rateLimit.allowed) {
        set.headers["Retry-After"] = String(rateLimit.retryAfterSeconds);
        return status(429, { error: rateLimit.error });
      }

      const projectId = body.projectId ?? LEGACY_PROJECT_ID;
      const [project] = await getDatabase().db.select({ id: projects.id }).from(projects).where(eq(projects.id, projectId));
      if (!project) return status(404, { error: "Project tidak ditemukan." });
      const result = await submitPublicStatusReport({ ...body, projectId });
      return status(201, result);
    },
    {
      body: t.Object({
        projectId: t.Optional(t.String({ format: "uuid" })),
        reporterName: t.String({ minLength: 2, maxLength: 100 }),
        serviceSlug: t.Optional(t.String({ minLength: 1, maxLength: 64 })),
        title: t.String({ minLength: 3, maxLength: 180 }),
        description: t.String({ minLength: 5, maxLength: 2000 }),
      }),
    },
  );
