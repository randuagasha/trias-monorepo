import { validationHint } from "./lib/validation";
import { LEGACY_PROJECT_ID } from "./lib/project";
import { teamRoutes } from "./modules/auth/team";
import { demoMode } from "./lib/mode";
import { cors } from "@elysiajs/cors";
import { sql } from "drizzle-orm";
import { Elysia } from "elysia";
import { getDatabase } from "./db";
import { resetAndSeedDemoData } from "./db/reset-demo";
import { approvalsRoutes } from "./modules/approvals/routes";
import { auditLogsRoutes } from "./modules/audit-logs/routes";
import { hasValidDemoResetSecret, requireTechLead } from "./modules/auth/guard";
import { authRoutes } from "./modules/auth/routes";
import { incidentsRoutes } from "./modules/incidents/routes";
import { runbooksRoutes } from "./modules/runbooks/routes";
import { servicesRoutes } from "./modules/services/routes";
import { statusRoutes } from "./modules/status/routes";

function normalizeOrigin(origin: string | undefined): string | null {
  const trimmed = origin?.trim();
  if (!trimmed) {
    return null;
  }
  return trimmed.replace(/\/+$/, "");
}

const allowedOrigins = new Set(
  (process.env.FRONTEND_URL ?? "").split(",")
    .map(normalizeOrigin)
    .filter((origin): origin is string => origin !== null),
);

if (process.env.VERCEL_ENV !== "production") allowedOrigins.add("http://localhost:3000");

const app = new Elysia({ prefix: "/api" })
  .onRequest(({ request, set }) => {
    set.headers["Content-Security-Policy"] = "default-src 'none'; frame-ancestors 'none'; base-uri 'none'";
    set.headers["X-Frame-Options"] = "DENY";
    set.headers["X-Content-Type-Options"] = "nosniff";
    set.headers["Referrer-Policy"] = "no-referrer";
    const path = new URL(request.url).pathname;
    const isPublic = request.method === "GET" && /^\/api\/(health|status)\/?$/.test(path);
    if (!isPublic) set.headers["Cache-Control"] = "private, no-store";
  })
  .use(
    cors({
      origin: (request) => {
        const origin = normalizeOrigin(request.headers.get("origin") ?? undefined);
        return origin !== null && allowedOrigins.has(origin);
      },
      allowedHeaders: ["Authorization", "Content-Type", "x-demo-reset-secret", "x-webhook-key"],
      exposeHeaders: ["Retry-After"],
      credentials: false,
    }),
  )
  .onError(({ code, error, request, status }) => {
    if (code !== "PARSE" && code !== "VALIDATION") return;
    const path = new URL(request.url).pathname.replace(/\/$/, "");
    if (path.endsWith("/incidents/report")) return;
    if (code === "PARSE") return status(422, { error: "Format JSON tidak valid. Periksa tanda kutip dan koma." });
    if (error.type !== "response") {
      return status(422, { error: validationHint(path, error.valueError?.path) });
    }
  })
  .get("/health", async ({ status }) => {
    try {
      await getDatabase().db.execute(sql`select 1`);
      return { status: "ok" } as const;
    } catch {
      return status(503, { status: "unavailable" } as const);
    }
  })
  .use(authRoutes)
  .use(teamRoutes)
  .use(incidentsRoutes)
  .use(approvalsRoutes)
  .use(servicesRoutes)
  .use(statusRoutes)
  .use(runbooksRoutes)
  .use(auditLogsRoutes)
  .post("/demo/reset", async ({ request, status }) => {
    if (!demoMode) return status(404, { error: "Tidak ditemukan." });
    if (!hasValidDemoResetSecret(request)) {
      const auth = await requireTechLead(request);
      if (!auth.ok) {
        return status(auth.statusCode, { error: auth.error });
      }
      if (auth.user.projectId !== LEGACY_PROJECT_ID) return status(403, { error: "Khusus tim demo." });
    }

    const summary = await resetAndSeedDemoData();
    return {
      status: "ok" as const,
      message: "Data demo sintetis berhasil direset ke kondisi awal.",
      summary,
    };
  });

export type App = typeof app;
export default app;
