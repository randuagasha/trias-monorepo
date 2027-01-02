import { hashSessionToken } from "../../lib/crypto";
import { timingSafeEqual } from "node:crypto";
import { resolveSessionByToken, type AuthenticatedUser } from "./service";

export type AuthCheckResult =
  | {
      ok: true;
      user: AuthenticatedUser;
      token: string;
      tokenHash: string;
    }
  | {
      ok: false;
      statusCode: 401 | 403;
      error: string;
    };

export function extractBearerToken(request: Request): string | null {
  const header = request.headers.get("authorization");
  if (!header) {
    return null;
  }

  const [scheme, token] = header.trim().split(/\s+/);
  if (scheme?.toLowerCase() !== "bearer" || !token) {
    return null;
  }

  return token;
}

export async function requireSession(request: Request): Promise<AuthCheckResult> {
  const token = extractBearerToken(request);
  if (!token) {
    return {
      ok: false,
      statusCode: 401,
      error: "Autentikasi diperlukan. Sertakan header Authorization Bearer token.",
    };
  }

  const session = await resolveSessionByToken(token);
  if (!session) {
    return {
      ok: false,
      statusCode: 401,
      error: "Sesi tidak valid atau sudah kedaluwarsa. Silakan login kembali.",
    };
  }

  return {
    ok: true,
    user: session.user,
    token,
    tokenHash: session.tokenHash,
  };
}

export async function requireManagedSession(request: Request): Promise<AuthCheckResult> {
  const auth = await requireSession(request);
  if (!auth.ok || auth.user.hasManagedIntegrations) return auth;
  return { ok: false, statusCode: 403, error: "Integrasi ini belum tersedia di project Anda." };
}

export async function requireTechLead(request: Request): Promise<AuthCheckResult> {
  const sessionResult = await requireSession(request);
  if (!sessionResult.ok) {
    return sessionResult;
  }

  if (sessionResult.user.role !== "TECH_LEAD") {
    return {
      ok: false,
      statusCode: 403,
      error: "Akses ditolak. Aksi ini hanya diizinkan untuk role TECH_LEAD.",
    };
  }

  return sessionResult;
}

function matchesSecretHeader(
  request: Request,
  headerName: string,
  expectedEnvValue: string | undefined,
): boolean {
  const expectedSecret = expectedEnvValue?.trim();
  const providedSecret = request.headers.get(headerName)?.trim();

  if (!expectedSecret || !providedSecret) {
    return false;
  }

  const expectedBuf = Buffer.from(expectedSecret, "utf8");
  const providedBuf = Buffer.from(providedSecret, "utf8");

  if (expectedBuf.length !== providedBuf.length) {
    return false;
  }

  return timingSafeEqual(expectedBuf, providedBuf);
}

export function hasValidDemoResetSecret(request: Request): boolean {
  return matchesSecretHeader(request, "x-demo-reset-secret", process.env.DEMO_RESET_SECRET);
}

export function webhookCredential(request: Request) {
  const key = request.headers.get("x-webhook-key")?.trim();
  if (!key || key.length > 512) return null;
  return matchesSecretHeader(request, "x-webhook-key", process.env.WEBHOOK_API_KEY)
    ? { legacy: true as const }
    : { legacy: false as const, hash: hashSessionToken(key) };
}
