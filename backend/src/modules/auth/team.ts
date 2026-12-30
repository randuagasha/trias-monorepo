import { and, asc, eq, gt, isNotNull } from "drizzle-orm";
import { Elysia, t } from "elysia";
import { getDatabase } from "../../db";
import { invitations, projects, users } from "../../db/schema";
import { generateSessionToken, hashSessionToken } from "../../lib/crypto";
import { checkRateLimit } from "../../lib/rate-limit";
import { requireSession, requireTechLead } from "./guard";

const invitationLifetime = 48 * 60 * 60 * 1000;

export const teamRoutes = new Elysia({ name: "team", prefix: "/team" })
  .get("/", async ({ request, status }) => {
    const auth = await requireSession(request);
    if (!auth.ok) return status(auth.statusCode, { error: auth.error });
    const { projectId, role } = auth.user;
    const { db } = getDatabase();
    const [project] = await db.select({
      name: projects.name, hasWebhook: isNotNull(projects.webhookHash),
    }).from(projects).where(eq(projects.id, projectId));
    const members = await db.select({
      id: users.id, name: users.name, email: users.email, role: users.role,
    }).from(users).where(eq(users.projectId, projectId)).orderBy(asc(users.name));
    const pending = role === "TECH_LEAD" ? await db.select({
      id: invitations.id, email: invitations.email, expiresAt: invitations.expiresAt,
    }).from(invitations).where(and(
      eq(invitations.projectId, projectId), gt(invitations.expiresAt, new Date()),
    )).orderBy(asc(invitations.expiresAt)) : [];
    return { project, members, pending };
  })
  .post("/preview", async ({ body, status }) => {
    const [invite] = await getDatabase().db.select({ projectName: projects.name })
      .from(invitations).innerJoin(projects, eq(projects.id, invitations.projectId))
      .where(and(eq(invitations.tokenHash, hashSessionToken(body.token)), gt(invitations.expiresAt, new Date())));
    if (!invite) return status(404, { error: "Undangan sudah tidak berlaku. Minta link baru ke Tech Lead." });
    return invite;
  }, { body: t.Object({ token: t.String({ pattern: "^[a-f0-9]{64}$" }) }) })
  .post("/invitations", async ({ request, body, status }) => {
    const auth = await requireTechLead(request);
    if (!auth.ok) return status(auth.statusCode, { error: auth.error });
    const { projectId } = auth.user;
    const limit = checkRateLimit("invite:" + projectId, request);
    if (!limit.allowed) return status(429, { error: limit.error });
    const { db } = getDatabase();
    const email = body.email.trim().toLowerCase();
    if (email.endsWith("@triase.demo")) return status(400, { error: "Gunakan alamat email kerja." });
    const [member] = await db.select({ id: users.id }).from(users).where(eq(users.email, email));
    if (member) return status(409, { error: "Email ini sudah terdaftar. Gunakan email lain." });

    const token = generateSessionToken();
    const tokenHash = hashSessionToken(token);
    const expiresAt = new Date(Date.now() + invitationLifetime);
    const [invite] = await db.insert(invitations).values({ projectId, email, tokenHash, expiresAt })
      .onConflictDoUpdate({
        target: [invitations.projectId, invitations.email],
        set: { tokenHash, expiresAt },
      }).returning({ id: invitations.id });
    return { id: invite.id, token, email };
  }, { body: t.Object({ email: t.String({ format: "email", maxLength: 254 }) }) })
  .delete("/invitations/:id", async ({ request, params, status }) => {
    const auth = await requireTechLead(request);
    if (!auth.ok) return status(auth.statusCode, { error: auth.error });
    const [removed] = await getDatabase().db.delete(invitations).where(and(
      eq(invitations.projectId, auth.user.projectId), eq(invitations.id, params.id),
    )).returning({ id: invitations.id });
    if (!removed) return status(404, { error: "Undangan sudah tidak berlaku." });
    return { ok: true };
  }, { params: t.Object({ id: t.String({ format: "uuid" }) }) })
  .post("/webhook", async ({ request, status }) => {
    const auth = await requireTechLead(request);
    if (!auth.ok) return status(auth.statusCode, { error: auth.error });
    const key = generateSessionToken();
    await getDatabase().db.update(projects).set({ webhookHash: hashSessionToken(key) })
      .where(eq(projects.id, auth.user.projectId));
    return { key };
  });
