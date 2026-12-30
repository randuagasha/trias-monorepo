// Run with Bun on a disposable, migrated local PostgreSQL database.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

const url = new URL(process.env.PROJECT_TEST_DATABASE_URL ?? "about:blank");
assert.ok(["localhost", "127.0.0.1"].includes(url.hostname) && url.pathname.endsWith("_test"),
  "Set PROJECT_TEST_DATABASE_URL to a disposable local database ending in _test.");
process.env.DATABASE_URL = url.href;
process.env.TRIASE_DEMO_MODE = "false";
process.env.RATE_LIMIT_MAX_PER_MIN = "100";
const { default: app } = await import("./src/index.ts");
const { getDatabase } = await import("./src/db/index.ts");
const { approvalRequests } = await import("./src/db/schema.ts");
const { client, db } = getDatabase();

async function request(path, token, body, expected = 200, method = body ? "POST" : "GET", headers = {}) {
  const response = await app.handle(new Request("http://localhost/api/" + path, {
    method,
    headers: { "Content-Type": "application/json", ...(token && { Authorization: "Bearer " + token }), ...headers },
    body: body ? JSON.stringify(body) : undefined,
  }));
  if (expected === null) return response.status;
  assert.equal(response.status, expected, method + " " + path + " returned " + response.status);
  return response.json();
}

const suffix = randomUUID().slice(0, 8);
const profile = { name: "Test Lead", password: "Qa!" + randomUUID() };
const email = (name) => name + suffix + "@example.com";
const register = (name) => request("auth/register", null,
  { ...profile, email: email(name), projectName: "Project " + name }, 201);

try {
  const a = await register("alpha");
  const b = await register("bravo");
  assert.equal(a.user.role, "TECH_LEAD");
  assert.notEqual(a.user.projectId, b.user.projectId);
  await request("auth/register", null, { ...profile, email: email("no-project") }, 400);
  await request("team", null, undefined, 401);
  const invite = (name) => request("team/invitations", a.token, { email: email(name) });
  const old = await invite("dev");
  const current = await invite("dev");
  const preview = (token, status) => request("team/preview", null, { token }, status);
  await preview(old.token, 404);
  assert.equal((await preview(current.token, 200)).projectName, "Project alpha");
  const claim = { ...profile, email: email("dev"), inviteToken: current.token };
  await request("auth/register", null, { ...claim, email: email("wrong") }, 400);
  await request("team/invitations/" + current.id, b.token, undefined, 404, "DELETE");
  const attempts = await Promise.all([1, 2].map(() => request("auth/register", null, claim, null)));
  assert.equal(attempts.filter((code) => code === 201).length, 1);
  assert.ok(attempts.every((code) => [201, 400, 409].includes(code)));
  await preview(current.token, 404);
  const dev = await request("auth/login", null, { email: claim.email, password: claim.password });
  assert.equal(dev.user.role, "DEVELOPER");
  assert.equal(dev.user.projectId, a.user.projectId);
  await request("team/invitations", dev.token, { email: email("other") }, 403);
  await request("team/webhook", dev.token, undefined, 403, "POST");
  assert.equal((await request("team", dev.token)).members.length, 2);
  assert.equal((await request("team", b.token)).members.length, 1);
  const revoked = await invite("revoked");
  await request("team/invitations/" + revoked.id, a.token, undefined, 200, "DELETE");
  await preview(revoked.token, 404);
  const expired = await invite("expired");
  await client`UPDATE invitations SET expires_at = now() - interval '1 day' WHERE id = ${expired.id}`;
  await request("auth/register", null, { ...profile, email: email("expired"), inviteToken: expired.token }, 400);
  console.log("PASS registration, invitation, reissue, race, revocation, expiry and role checks");

  const service = { slug: "checkout-api", name: "Checkout", endpointPath: "/pay", criticality: "P1", description: "Checkout test" };
  const first = await request("services", a.token, service, 201);
  await request("services", b.token, { ...service, name: "Other" }, 201);
  await request("services/" + first.item.id, b.token, { name: "Invalid" }, 404, "PATCH");
  assert.equal((await request("services", dev.token)).items.length, 1);
  const rotate = () => request("team/webhook", a.token, undefined, 200, "POST");
  const report = (key, status) => request("incidents/report", null, {
    title: "Payment failed", description: "Error on payment", serviceSlug: service.slug,
  }, status, "POST", { "x-webhook-key": key });
  const stale = await rotate();
  const active = await rotate();
  await report(stale.key, 401);
  const { item } = await report(active.key, 201);
  assert.equal(item.serviceId, first.item.id);
  assert.equal((await request("incidents", b.token)).items.length, 0);
  await request("incidents/" + item.id, dev.token);
  await request("incidents/" + item.id, b.token, undefined, 404);
  await request("incidents/" + item.id + "/investigate", b.token, undefined, 404, "POST");
  await request("incidents/" + item.id + "/verify-recovery", a.token, undefined, 403, "POST");
  await request("incidents/" + item.id + "/escalate", b.token, { reason: "Escalate this incident" }, 404);
  assert.equal((await request("audit-logs", b.token)).items.length, 1);
  console.log("PASS service, webhook rotation, incident, investigation, escalation and audit isolation");

  await client`UPDATE incidents SET status = 'WAITING_APPROVAL' WHERE id = ${item.id}`;
  const actions = { createGithubIssue: false, updateStatusPage: true, sendClientEmail: false };
  const [approval] = await db.insert(approvalRequests).values({
    incidentId: item.id, actionsConfig: actions, githubIssueTitle: "Issue",
    githubIssueBody: "Details", statusPageDraft: "Checking checkout", clientEmailDraft: "Draft",
  }).returning();
  const approve = "approvals/" + approval.id + "/approve";
  await request(approve, dev.token, {}, 403);
  await request(approve, b.token, {}, 404);
  await request(approve, a.token, { actionsConfig: { ...actions, createGithubIssue: true } }, 403);
  assert.equal((await request("approvals", b.token)).items.length, 0);
  await request(approve, a.token, {});
  await request("incidents/" + item.id + "/resolve", b.token, {}, 404);
  await request("incidents/" + item.id + "/resolve", a.token, {
    confirmUnverified: true, overrideReason: "Checked manually", saveAsRunbook: true,
  });
  assert.equal((await request("runbooks", b.token)).items.length, 0);
  assert.equal((await request("runbooks", a.token)).items.length, 1);
  assert.equal((await request("status?projectId=" + a.user.projectId)).updates.length, 2);
  assert.equal((await request("status?projectId=" + b.user.projectId)).updates.length, 0);
  console.log("PASS approval, status, resolve and runbook isolation");
} finally {
  await client.end();
}
