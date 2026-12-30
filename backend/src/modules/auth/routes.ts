import { demoMode } from "../../lib/mode";
import { Elysia, t } from "elysia";
import { checkRateLimit } from "../../lib/rate-limit";
import { requireSession } from "./guard";
import {
  loginWithDemoRole,
  loginWithPassword,
  registerWithPassword,
  revokeSessionByToken,
} from "./service";

export const authRoutes = new Elysia({ name: "auth", prefix: "/auth" })
  .onError(({ code, error, request, status }) => {
    if (code !== "UNKNOWN" && code !== "INTERNAL_SERVER_ERROR") return;
    console.error("Auth request failed.", {
      code,
      method: request.method,
      path: new URL(request.url).pathname,
      errorName: error instanceof Error ? error.name : "UnknownError",
    });
    return status(500, { error: "Layanan akun sedang bermasalah. Coba lagi nanti." });
  })
  .post(
    "/register",
    async ({ body, request, set, status }) => {
      const rateLimit = checkRateLimit("auth:register", request);
      if (!rateLimit.allowed) {
        set.headers["Retry-After"] = String(rateLimit.retryAfterSeconds);
        return status(429, { error: rateLimit.error });
      }

      const result = await registerWithPassword(body);
      if (!result.ok) {
        return status(result.statusCode, { error: result.error });
      }

      return status(201, result.session);
    },
    {
      body: t.Object({
        projectName: t.Optional(t.String({ minLength: 2, maxLength: 100 })),
        inviteToken: t.Optional(t.String({ pattern: "^[a-f0-9]{64}$" })),
        name: t.String({ minLength: 2, maxLength: 100 }),
        email: t.String({ format: "email" }),
        password: t.String({ minLength: 8, maxLength: 128 }),
      }),
    },
  )
  .post(
    "/login",
    async ({ body, status }) => {
      const result = await loginWithPassword(body.email, body.password);
      if (!result) {
        return status(401, {
          error: "Email atau kata sandi tidak valid.",
        });
      }

      return result;
    },
    {
      body: t.Object({
        email: t.String({ format: "email" }),
        password: t.String({ minLength: 1 }),
      }),
    },
  )
  .post(
    "/demo-login",
    async ({ body, status }) => {
      if (!demoMode) return status(404, { error: "Tidak ditemukan." });
      const result = await loginWithDemoRole(body.role);
      if (!result) {
        return status(404, {
          error: "Akun demo belum tersedia. Jalankan seed database terlebih dahulu.",
        });
      }

      return result;
    },
    {
      body: t.Object({
        role: t.Union([t.Literal("TECH_LEAD"), t.Literal("DEVELOPER")]),
      }),
    },
  )
  .get("/me", async ({ request, status }) => {
    const auth = await requireSession(request);
    if (!auth.ok) {
      return status(auth.statusCode, { error: auth.error });
    }

    return { user: auth.user };
  })
  .post("/logout", async ({ request, status }) => {
    const auth = await requireSession(request);
    if (!auth.ok) {
      return status(auth.statusCode, { error: auth.error });
    }

    await revokeSessionByToken(auth.token);
    return { message: "Berhasil keluar dari sesi." };
  });
