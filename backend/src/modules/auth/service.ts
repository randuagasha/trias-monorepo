import { getProjectDisplayName, LEGACY_PROJECT_ID } from "../../lib/project";
import { demoMode } from "../../lib/mode";

import { and, eq, gt } from "drizzle-orm";
import { getDatabase } from "../../db";
import { DEMO_ACCOUNTS } from "../../db/reset-demo";
import { invitations, projects, sessions, users } from "../../db/schema";
import {
  generateSessionToken,
  hashPassword,
  hashSessionToken,
  verifyPassword,
} from "../../lib/crypto";
import type { UserRole } from "../../types/incident";

const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export interface AuthenticatedUser {
  projectId: string;
  projectName: string;
  hasManagedIntegrations: boolean;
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

export function validatePasswordPolicy(password: string): string | null {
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

function toPublicUser(row: typeof users.$inferSelect, projectName: string): AuthenticatedUser {
  return {
    projectId: row.projectId,
    projectName: getProjectDisplayName(row.projectId, projectName),
    hasManagedIntegrations: row.projectId === LEGACY_PROJECT_ID,
    id: row.id,
    email: row.email,
    name: row.name,
    role: row.role,
  };
}

function blockedDemoAccount(email: string) {
  return !demoMode && email.toLowerCase().endsWith("@triase.demo");
}

async function createSessionForUser(
  user: typeof users.$inferSelect,
  db: Pick<ReturnType<typeof getDatabase>["db"], "select" | "insert"> = getDatabase().db,
): Promise<AuthSessionResult> {
  const token = generateSessionToken();
  const tokenHash = hashSessionToken(token);
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

  await db.insert(sessions).values({
    userId: user.id,
    tokenHash,
    expiresAt,
  });

  const [project] = await db.select({ name: projects.name }).from(projects).where(eq(projects.id, user.projectId));
  return { token, user: toPublicUser(user, project.name) };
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

  // A reset must not leave a session issued with the previous password.
  return db.transaction(async (tx) => {
    const [current] = await tx.select().from(users).where(eq(users.id, userRow.id)).for("share");
    if (!current || current.passwordHash !== userRow.passwordHash) return null;
    return createSessionForUser(current, tx);
  });
}

export async function registerWithPassword(input: {
  name: string;
  email: string;
  password: string;
  projectName?: string;
  inviteToken?: string;
}): Promise<RegisterResult> {
  const name = input.name.trim();
  const normalizedEmail = input.email.trim().toLowerCase();

  const projectName = input.projectName?.trim() ?? "";
  if (input.inviteToken ? input.projectName !== undefined : projectName.length < 2) {
    return { ok: false, statusCode: 400, error: "Isi nama project atau gunakan link undangan." };
  }
  if (normalizedEmail.endsWith("@triase.demo")) {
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
    return await db.transaction(async (tx): Promise<RegisterResult> => {
      let projectId: string;
      if (input.inviteToken) {
        // Claim once. A failed user or session insert also rolls back the claim.
        const [invite] = await tx.delete(invitations).where(and(
          eq(invitations.tokenHash, hashSessionToken(input.inviteToken)),
          eq(invitations.email, normalizedEmail),
          gt(invitations.expiresAt, new Date()),
        )).returning();
        if (!invite) {
          return { ok: false, statusCode: 400, error: "Email tidak cocok atau undangan sudah tidak berlaku." };
        }
        projectId = invite.projectId;
      } else {
        const [project] = await tx.insert(projects).values({ name: projectName }).returning();
        projectId = project.id;
      }

      const [created] = await tx.insert(users).values({
        projectId, email: normalizedEmail, name, passwordHash,
        role: input.inviteToken ? "DEVELOPER" : "TECH_LEAD",
      }).returning();
      await tx.delete(invitations).where(eq(invitations.email, normalizedEmail));
      const session = await createSessionForUser(created, tx);
      return { ok: true, session };
    });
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

  return createSessionForUser(userRow);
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
        projectName: projects.name,
        projectId: users.projectId,
        id: users.id,
        email: users.email,
        name: users.name,
        role: users.role,
      },
      tokenHash: sessions.tokenHash,
    })
    .from(sessions)
    .innerJoin(users, eq(sessions.userId, users.id))
    .innerJoin(projects, eq(projects.id, users.projectId))
    .where(and(eq(sessions.tokenHash, tokenHash), gt(sessions.expiresAt, now)))
    .limit(1);

  if (record && blockedDemoAccount(record.user.email)) return null;
  if (!record) return null;
  const { projectId, projectName } = record.user;
  return {
    ...record,
    user: {
      ...record.user,
      projectName: getProjectDisplayName(projectId, projectName),
      hasManagedIntegrations: projectId === LEGACY_PROJECT_ID,
    },
  };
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
