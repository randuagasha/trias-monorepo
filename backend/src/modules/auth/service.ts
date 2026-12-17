import { and, eq, gt } from "drizzle-orm";
import { getDatabase } from "../../db";
import { DEMO_ACCOUNTS } from "../../db/reset-demo";
import { sessions, users } from "../../db/schema";
import { generateSessionToken, hashSessionToken, verifyPassword } from "../../lib/crypto";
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

function toPublicUser(row: typeof users.$inferSelect): AuthenticatedUser {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    role: row.role,
  };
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
  const { db } = getDatabase();
  const normalizedEmail = email.trim().toLowerCase();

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

export async function loginWithDemoRole(role: UserRole): Promise<AuthSessionResult | null> {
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
