import { cors } from "@elysiajs/cors";
import { sql } from "drizzle-orm";
import { Elysia } from "elysia";
import { getDatabase } from "./db";

const allowedOrigins = new Set(["http://localhost:3000", process.env.FRONTEND_URL]);

const app = new Elysia({ prefix: "/api" })
  .use(
    cors({
      origin: (request) => allowedOrigins.has(request.headers.get("origin") ?? ""),
      credentials: false,
    }),
  )
  .get("/health", async ({ status }) => {
    try {
      await getDatabase().db.execute(sql`select 1`);
      return { status: "ok" } as const;
    } catch {
      return status(503, { status: "unavailable" } as const);
    }
  });

export type App = typeof app;
export default app;
