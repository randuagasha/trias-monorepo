import { and, asc, eq, gt, sql } from "drizzle-orm";
import { Elysia, t } from "elysia";
import { getDatabase } from "../../db";
import { connectionStatus } from "../incidents/webhook";
import { auditLogs, invitations, projects, users } from "../../db/schema";
import { generateSessionToken, hashSessionToken } from "../../lib/crypto";
import { getProjectDisplayName } from "../../lib/project";
import { enforceRateLimit } from "../../lib/rate-limit";
import { requireSession, requireTechLead } from "./guard";

const invitationLifetime = 48 * 60 * 60 * 1000;

export const teamRoutes = new Elysia({ name: "team", prefix: "/team" })
  .get("/", async ({ request, status }) => {
    const auth = await requireSession(request);
    if (!auth.ok) return status(auth.statusCode, { error: auth.error });
    const { projectId, role } = auth.user;
    const { db } = getDatabase();
    const [project] = await db.select({
      name: projects.name, hasWebhook: sql<boolean>`${projects.webhookHash} is not null`,
    }).from(projects).where(eq(projects.id, projectId));
    const members = await db.select({
      id: users.id, name: users.name, email: users.email, role: users.role,
    }).from(users).where(eq(users.projectId, projectId)).orderBy(asc(users.name));
    const pending = role === "TECH_LEAD" ? await db.select({
      id: invitations.id, email: invitations.email, expiresAt: invitations.expiresAt,
    }).from(invitations).where(and(
      eq(invitations.projectId, projectId), gt(invitations.expiresAt, new Date()),
    )).orderBy(asc(invitations.expiresAt)) : [];
    return {
      project: project && { ...project, name: getProjectDisplayName(projectId, project.name) },
      members,
      pending,
    };
  })
  .post("/preview", async ({ body, status }) => {
    const [invite] = await getDatabase().db.select({ projectId: projects.id, projectName: projects.name })
      .from(invitations).innerJoin(projects, eq(projects.id, invitations.projectId))
      .where(and(eq(invitations.tokenHash, hashSessionToken(body.token)), gt(invitations.expiresAt, new Date())));
    if (!invite) return status(404, { error: "Undangan sudah tidak berlaku. Minta link baru ke Tech Lead." });
    return { projectName: getProjectDisplayName(invite.projectId, invite.projectName) };
  }, { body: t.Object({ token: t.String({ pattern: "^[a-f0-9]{64}$" }) }) })
  .post("/invitations", async ({ request, body, status, set }) => {
    const auth = await requireTechLead(request);
    if (!auth.ok) return status(auth.statusCode, { error: auth.error });
    const { projectId } = auth.user;
    const limited = await enforceRateLimit("invite:" + projectId, request, set);
    if (limited) return limited;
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
  .get("/webhook/:serviceId", async ({ params, request, status }) => {
    const auth = await requireSession(request);
    if (!auth.ok) return status(auth.statusCode, { error: auth.error });
    const result = await connectionStatus(auth.user.projectId, params.serviceId);
    if (!result) return status(404, { error: "Layanan tidak ditemukan." });
    return result;
  }, { params: t.Object({ serviceId: t.String({ format: "uuid" }) }) })
  .delete("/webhook", async ({ request, status }) => {
    const auth = await requireTechLead(request);
    if (!auth.ok) return status(auth.statusCode, { error: auth.error });
    await changeWebhookKey(auth.user, null);
    return { revoked: true };
  })
  .post("/webhook", async ({ request, status }) => {
    const auth = await requireTechLead(request);
    if (!auth.ok) return status(auth.statusCode, { error: auth.error });
    const key = generateSessionToken();
    await changeWebhookKey(auth.user, hashSessionToken(key));
    return { key };
  });

async function changeWebhookKey(actor: { id: string; projectId: string; role: string }, webhookHash: string | null) {
  await getDatabase().db.transaction(async (tx) => {
    await tx.update(projects).set({ webhookHash }).where(eq(projects.id, actor.projectId));
    await tx.insert(auditLogs).values({
      projectId: actor.projectId, actorId: actor.id, actorRole: actor.role,
      metadata: {},
      action: webhookHash ? "WEBHOOK_KEY_ISSUED" : "WEBHOOK_KEY_REVOKED",
    });
  });
}
