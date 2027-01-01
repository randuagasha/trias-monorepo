import { recordFailure } from "../audit-logs/monitoring";
import { and, eq, gt, lt, sql } from "drizzle-orm";
import { getDatabase } from "../../db";
import { auditLogs, passwordResets, sessions, users } from "../../db/schema";
import { isEmailConfigured, sendClientNotificationEmail } from "../../integrations/email";
import { generateSessionToken, hashPassword, hashSessionToken, verifyPassword } from "../../lib/crypto";
import { validatePasswordPolicy } from "./service";

export function recoveryOrigin() {
  const value = process.env.FRONTEND_URL?.split(",")[0]?.trim();
  if (!value || !URL.canParse(value)) return null;
  const url = new URL(value);
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (url.username || url.password || url.search || url.hash || url.pathname !== "/") return null;
  if (local && (process.env.VERCEL_ENV === "production" || process.env.NODE_ENV === "production")) return null;
  if (url.protocol !== "https:" && !(local && url.protocol === "http:")) return null;
  return url.origin;
}

export async function issuePasswordReset(email: string) {
  const address = email.trim().toLowerCase();
  if (address.endsWith("@triase.demo")) return null;
  const token = generateSessionToken();
  const tokenHash = hashSessionToken(token);
  return getDatabase().db.transaction(async (tx) => {
    const [user] = await tx.select({ id: users.id, projectId: users.projectId }).from(users).where(eq(users.email, address)).for("update");
    if (!user) return null;
    const times = { requestedAt: sql`now()`, expiresAt: sql`now() + interval '15 minutes'` };
    const [issued] = await tx.insert(passwordResets).values({ userId: user.id, tokenHash, ...times })
      .onConflictDoUpdate({
        target: passwordResets.userId,
        set: { tokenHash, ...times },
        setWhere: lt(passwordResets.requestedAt, sql`now() - interval '2 minutes'`),
      }).returning({ userId: passwordResets.userId });
    return issued ? { token, address, projectId: user.projectId } : null;
  });
}

export async function requestPasswordReset(email: string, origin: string) {
  const issued = await issuePasswordReset(email);
  if (!issued) return;
  try {
    await sendClientNotificationEmail({
      to: issued.address,
      subject: "Atur ulang kata sandi TRIASE",
      body: [
        "Gunakan tautan sekali pakai ini dalam 15 menit untuk membuat kata sandi baru.",
        origin + "/login#reset=" + issued.token,
        "Jika Anda tidak meminta perubahan ini, abaikan email ini. Jangan bagikan tautan ini kepada siapa pun.",
      ].join("\n\n"),
    });
  } catch {
    await recordFailure({ projectId: issued.projectId, channel: "email", reason: "recovery" });
  }
}

const invalid = { ok: false as const, error: "Link tidak valid atau sudah kedaluwarsa. Minta link baru." };
type Proof = { token: string } | { userId: string; currentPassword: string };

export async function replacePassword(proof: Proof, password: string) {
  const problem = validatePasswordPolicy(password);
  if (problem) return { ok: false as const, error: problem };
  const { db } = getDatabase();
  const result = await db.transaction(async (tx) => {
    const reset = "token" in proof;
    const tokenHash = reset ? hashSessionToken(proof.token) : null;
    const userId = reset
      ? (await tx.select({ id: passwordResets.userId }).from(passwordResets)
        .where(eq(passwordResets.tokenHash, tokenHash!)))[0]?.id
      : proof.userId;
    if (!userId) return invalid;
    const [user] = await tx.select().from(users).where(eq(users.id, userId)).for("update");
    if (!user || user.email.endsWith("@triase.demo")) return invalid;
    if (reset) {
      const [valid] = await tx.select({ id: passwordResets.userId }).from(passwordResets).where(and(
        eq(passwordResets.userId, userId), eq(passwordResets.tokenHash, tokenHash!),
        gt(passwordResets.expiresAt, sql`clock_timestamp()`),
      ));
      if (!valid) return invalid;
    } else if (!verifyPassword(proof.currentPassword, user.passwordHash)) {
      return { ok: false as const, error: "Kata sandi saat ini tidak cocok." };
    }
    if (verifyPassword(password, user.passwordHash)) {
      return { ok: false as const, error: "Pilih kata sandi yang berbeda dari sebelumnya." };
    }
    await tx.update(users).set({ passwordHash: hashPassword(password) }).where(eq(users.id, userId));
    await tx.delete(passwordResets).where(eq(passwordResets.userId, userId));
    await tx.delete(sessions).where(eq(sessions.userId, userId));
    await tx.insert(auditLogs).values({
      projectId: user.projectId, actorId: userId, actorRole: user.role,
      action: reset ? "PASSWORD_RESET" : "PASSWORD_CHANGED", metadata: {},
    });
    return { ok: true as const, email: user.email, projectId: user.projectId };
  });
  if (!result.ok) return result;
  if (isEmailConfigured()) {
    try {
      await sendClientNotificationEmail({
        to: result.email, subject: "Kata sandi TRIASE berubah",
        body: "Kata sandi Anda telah diubah. Semua sesi sudah diakhiri. Jika ini bukan Anda, segera atur ulang kata sandi melalui halaman masuk TRIASE dan hubungi tim Anda.",
      });
    } catch {
      await recordFailure({ projectId: result.projectId, channel: "email", reason: "password" });
    }
  } else {
    await recordFailure({ projectId: result.projectId, channel: "email", reason: "configuration" });
  }
  return { ok: true as const };
}
