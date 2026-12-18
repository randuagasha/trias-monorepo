import { Elysia, t } from "elysia";
import { checkRateLimit } from "../../lib/rate-limit";
import { getPublicStatusSummary, submitPublicStatusReport } from "./service";

export const statusRoutes = new Elysia({ name: "status", prefix: "/status" })
  .get("/", async () => {
    return getPublicStatusSummary();
  })
  .post(
    "/report",
    async ({ body, request, set, status }) => {
      const rateLimit = checkRateLimit("status:report", request);
      if (!rateLimit.allowed) {
        set.headers["Retry-After"] = String(rateLimit.retryAfterSeconds);
        return status(429, { error: rateLimit.error });
      }

      const result = await submitPublicStatusReport(body);
      return status(201, result);
    },
    {
      body: t.Object({
        reporterName: t.String({ minLength: 2, maxLength: 100 }),
        serviceSlug: t.Optional(t.String({ minLength: 1, maxLength: 64 })),
        title: t.String({ minLength: 3, maxLength: 180 }),
        description: t.String({ minLength: 5, maxLength: 2000 }),
      }),
    },
  );
