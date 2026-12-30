import { demoMode } from "../../lib/mode";

import { and, eq, gt } from "drizzle-orm";
import { getDatabase } from "../../db";
import { DEMO_ACCOUNTS } from "../../db/reset-demo";
import { sessions, users } from "../../db/schema";
import {
  generateSessionToken,
  hashPassword,
  hashSessionToken,
  verifyPassword,
} from "../../lib/crypto";
import type { UserRole } from "../../types/incident";

const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export interface AuthenticatedUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
}

export interface AuthSessionResult {
  token: string;
  user: AuthenticatedUser;
}

export type RegisterResult =
  | { ok: true; session: AuthSessionResult }
  | { ok: false; statusCode: 400 | 409; error: string };

function isUniqueEmailViolation(error: unknown): boolean {
  if (!error || typeof error !== "object") {
    return false;
  }

  const record = error as { code?: unknown; cause?: unknown };
  if (record.code === "23505") {
    return true;
  }

  if (record.cause && typeof record.cause === "object") {
    return (record.cause as { code?: unknown }).code === "23505";
  }

  return false;
}

function validatePasswordPolicy(password: string): string | null {
  if (password.length < 8) {
    return "Kata sandi minimal harus 8 karakter.";
  }
  if (!/[A-Z]/.test(password)) {
    return "Kata sandi harus mengandung minimal satu huruf kapital (A–Z).";
  }
  if (!/[0-9]/.test(password)) {
    return "Kata sandi harus mengandung minimal satu angka (0–9).";
  }
  if (!/[^A-Za-z0-9]/.test(password)) {
    return "Kata sandi harus mengandung minimal satu karakter khusus.";
  }
  return null;
}

function toPublicUser(row: typeof users.$inferSelect): AuthenticatedUser {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    role: row.role,
  };
}

function blockedDemoAccount(email: string) {
  return !demoMode && email.toLowerCase().endsWith("@triase.demo");
}

async function createSessionForUser(user: AuthenticatedUser): Promise<AuthSessionResult> {
  const { db } = getDatabase();
  const token = generateSessionToken();
  const tokenHash = hashSessionToken(token);
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

  await db.insert(sessions).values({
    userId: user.id,
    tokenHash,
    expiresAt,
  });

  return { token, user };
}

export async function loginWithPassword(
  email: string,
  password: string,
): Promise<AuthSessionResult | null> {
  const normalizedEmail = email.trim().toLowerCase();
  if (blockedDemoAccount(normalizedEmail)) return null;
  const { db } = getDatabase();
  const [userRow] = await db
    .select()
    .from(users)
    .where(eq(users.email, normalizedEmail))
    .limit(1);

  if (!userRow || !verifyPassword(password, userRow.passwordHash)) {
    return null;
  }

  return createSessionForUser(toPublicUser(userRow));
}

export async function registerWithPassword(input: {
  name: string;
  email: string;
  password: string;
}): Promise<RegisterResult> {
  const name = input.name.trim();
  const normalizedEmail = input.email.trim().toLowerCase();

  if (blockedDemoAccount(normalizedEmail)) {
    return { ok: false, statusCode: 400, error: "Gunakan alamat email kerja." };
  }
  if (name.length < 2) {
    return {
      ok: false,
      statusCode: 400,
      error: "Nama lengkap minimal harus 2 karakter.",
    };
  }

  const passwordError = validatePasswordPolicy(input.password);
  if (passwordError) {
    return {
      ok: false,
      statusCode: 400,
      error: passwordError,
    };
  }

  const { db } = getDatabase();
  const [existing] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, normalizedEmail))
    .limit(1);

  if (existing) {
    return {
      ok: false,
      statusCode: 409,
      error: "Email sudah terdaftar. Silakan masuk atau gunakan email lain.",
    };
  }

  const passwordHash = hashPassword(input.password);

  try {
    // Public registration always receives DEVELOPER so callers cannot self-elevate to TECH_LEAD.
    const [created] = await db
      .insert(users)
      .values({
        email: normalizedEmail,
        name,
        role: "DEVELOPER",
        passwordHash,
      })
      .returning();

    if (!created) {
      return {
        ok: false,
        statusCode: 409,
        error: "Gagal membuat akun. Silakan coba lagi.",
      };
    }

    const session = await createSessionForUser(toPublicUser(created));
    return { ok: true, session };
  } catch (error) {
    if (isUniqueEmailViolation(error)) {
      return {
        ok: false,
        statusCode: 409,
        error: "Email sudah terdaftar. Silakan masuk atau gunakan email lain.",
      };
    }
    throw error;
  }
}

export async function loginWithDemoRole(role: UserRole): Promise<AuthSessionResult | null> {
  if (!demoMode) return null;
  const { db } = getDatabase();
  const demoEmail = DEMO_ACCOUNTS[role].email;

  const [userRow] = await db
    .select()
    .from(users)
    .where(eq(users.email, demoEmail))
    .limit(1);

  if (!userRow) {
    return null;
  }

  return createSessionForUser(toPublicUser(userRow));
}

export async function resolveSessionByToken(
  token: string,
): Promise<{ user: AuthenticatedUser; tokenHash: string } | null> {
  const { db } = getDatabase();
  const tokenHash = hashSessionToken(token);
  const now = new Date();

  const [record] = await db
    .select({
      user: {
        id: users.id,
        email: users.email,
        name: users.name,
        role: users.role,
      },
      tokenHash: sessions.tokenHash,
    })
    .from(sessions)
    .innerJoin(users, eq(sessions.userId, users.id))
    .where(and(eq(sessions.tokenHash, tokenHash), gt(sessions.expiresAt, now)))
    .limit(1);

  if (record && blockedDemoAccount(record.user.email)) return null;
  return record ?? null;
}

export async function revokeSessionByToken(token: string): Promise<boolean> {
  const { db } = getDatabase();
  const tokenHash = hashSessionToken(token);

  const deleted = await db
    .delete(sessions)
    .where(eq(sessions.tokenHash, tokenHash))
    .returning({ id: sessions.id });

  return deleted.length > 0;
}
