import { recordFailure } from "../audit-logs/monitoring";
import { demoMode } from "../../lib/mode";
import { Elysia, t } from "elysia";
import { checkRateLimit } from "../../lib/rate-limit";
import { isEmailConfigured } from "../../integrations/email";
import { recoveryOrigin, replacePassword, requestPasswordReset } from "./recovery";
import { requireSession } from "./guard";
import {
  loginWithDemoRole,
  loginWithPassword,
  registerWithPassword,
  revokeSessionByToken,
} from "./service";

export const authRoutes = new Elysia({ name: "auth", prefix: "/auth" })
  .onError(({ code, error, request, status }) => {
    if (code === "VALIDATION" || code === "PARSE") {
      return status(422, { error: "Periksa kembali format email dan panjang kata sandi." });
    }
    if (code !== "UNKNOWN" && code !== "INTERNAL_SERVER_ERROR") return;
    if (new URL(request.url).pathname.endsWith("/forgot-password")) {
      void recordFailure({ channel: "email", reason: "recovery", httpStatus: 500 });
    }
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
    async ({ body, request, set, status }) => {
      const limit = checkRateLimit("auth:login", request);
      if (!limit.allowed) {
        set.headers["Retry-After"] = String(limit.retryAfterSeconds);
        return status(429, { error: limit.error });
      }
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
  .post("/forgot-password", async ({ body, request, status, set }) => {
    set.headers["Cache-Control"] = "no-store";
    const limit = checkRateLimit("auth:forgot", request);
    if (!limit.allowed) return status(429, { error: limit.error });
    const origin = recoveryOrigin();
    if (!origin || !isEmailConfigured()) {
      await recordFailure({ channel: "email", reason: "configuration", httpStatus: 503 });
      return status(503, { error: "Email pemulihan belum dikonfigurasi. Hubungi pengelola TRIASE." });
    }
    await Promise.all([
      requestPasswordReset(body.email, origin),
      new Promise(resolve => setTimeout(resolve, 1800)),
    ]);
    return { message: "Jika email terdaftar, cek kotak masuk dan spam. Link berlaku 15 menit. Tunggu 2 menit sebelum meminta lagi." };
  }, { body: t.Object({ email: t.String({ format: "email", maxLength: 254 }) }) })
  .post("/reset-password", async ({ body, request, status, set }) => {
    set.headers["Cache-Control"] = "no-store";
    const limit = checkRateLimit("auth:reset", request);
    if (!limit.allowed) return status(429, { error: limit.error });
    const result = await replacePassword({ token: body.token }, body.password);
    if (!result.ok) return status(400, { error: result.error });
    return result;
  }, { body: t.Object({
    token: t.String({ pattern: "^[a-f0-9]{64}$" }),
    password: t.String({ minLength: 8, maxLength: 128 }),
  }) })
  .post("/change-password", async ({ body, request, status }) => {
    const auth = await requireSession(request);
    if (!auth.ok) return status(auth.statusCode, { error: auth.error });
    const limit = checkRateLimit("auth:change:" + auth.user.id, request);
    if (!limit.allowed) return status(429, { error: limit.error });
    const result = await replacePassword({ userId: auth.user.id, currentPassword: body.currentPassword }, body.password);
    if (!result.ok) return status(400, { error: result.error });
    return result;
  }, { body: t.Object({
    currentPassword: t.String({ minLength: 1, maxLength: 128 }),
    password: t.String({ minLength: 8, maxLength: 128 }),
  }) })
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
