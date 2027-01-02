import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { eq } from "drizzle-orm";
import { getDatabase } from "./src/db";
import { approvalRequests, incidents } from "./src/db/schema";

const url = process.env.TRIASE_TEST_API_URL;
const second = process.env.TRIASE_TEST_SECOND_API_URL;
const enabled = process.env.TRIASE_TEST_WORKSPACE === "true";
const bearer = (token: string) => ({ authorization: "Bearer " + token });

function localOnly() {
  assert.match(url!, /^http:\/\/(localhost|127\.0\.0\.1):\d+$/);
  if (second) assert.match(second, /^http:\/\/(localhost|127\.0\.0\.1):\d+$/);
  const db = new URL(process.env.DATABASE_URL!);
  assert.ok(["127.0.0.1", "localhost"].includes(db.hostname) && db.pathname.endsWith("_test"));
  assert.notEqual(process.env.TRIASE_DEMO_MODE, "true");
}

async function call(path: string, expected: number, token?: string, body?: object, method = body ? "POST" : "GET", headers = {}) {
  const res = await fetch(url + "/api/" + path, {
    method,
    headers: { "content-type": "application/json", ...(token && bearer(token)), ...headers },
    body: body && JSON.stringify(body),
  });
  assert.equal(res.status, expected, method + " " + path + " returned " + res.status);
  assert.equal(res.headers.get("x-frame-options"), "DENY");
  assert.equal(res.headers.get("x-content-type-options"), "nosniff");
  assert.equal(res.headers.get("referrer-policy"), "no-referrer");
  assert.match(res.headers.get("content-security-policy") ?? "", /frame-ancestors 'none'/);
  if (method === "GET" && !path.startsWith("status?") && path !== "health") {
    assert.equal(res.headers.get("cache-control"), "private, no-store", path);
  }
  return res.json();
}

function signup(invite?: { token: string; email: string }) {
  return call("auth/register", 201, undefined, {
    name: "Penguji", password: "Qa!7" + randomUUID(),
    email: invite?.email ?? randomUUID() + "@example.test",
    ...(invite ? { inviteToken: invite.token } : { projectName: "QA Layanan" }),
  });
}

test("API headers, managed access before IDs, private cache and tenant isolation", { skip: !enabled }, async () => {
  localOnly();
  const { token } = await signup();
  await call("health", 200);
  for (const origin of ["http://localhost:3191", "https://unrelated.example.test"]) {
    const preflight = await fetch(url + "/api/auth/me", {
      method: "OPTIONS", headers: { origin, "access-control-request-method": "GET" },
    });
    assert.equal(preflight.status, 204);
    assert.equal(preflight.headers.get("access-control-allow-origin"), origin.endsWith(":3191") ? origin : null);
  }
  for (const path of ["auth/me", "team", "services", "incidents", "approvals", "runbooks", "audit-logs", "audit-logs/integrations"]) {
    await call(path, 401);
    await call(path, 200, token);
  }
  for (const path of ["approvals/bad/draft-base", "approvals/bad/pricing-check", "incidents/bad/external/bad"]) {
    await call(path, 401);
    await call(path, 403, token);
  }
  for (const path of ["verify-recovery", "investigate?mode=external", "external/bad/cancel", "external/bad/import"]) {
    const body = path.endsWith("import") ? { result: "{}" } : undefined;
    await call("incidents/bad/" + path, 401, undefined, body, "POST");
    await call("incidents/bad/" + path, 403, token, body, "POST");
  }
  await call("incidents/bad/investigate", 400, token, undefined, "POST");
  await call("incidents/" + randomUUID() + "/investigate", 404, token, undefined, "POST");
  await call("approvals/bad/approve", 403, token, {
    actionsConfig: { createGithubIssue: true, updateStatusPage: false, sendClientEmail: false },
  });
});

test("archive, restore, health override, concurrent approval, historical incidents and runbooks", { skip: !enabled }, async () => {
  localOnly();
  const { db } = getDatabase();
  const { token, user } = await signup();
  const other = await signup();
  const email = randomUUID() + "@example.test";
  const invite = await call("team/invitations", 200, token, { email });
  const dev = await signup({ token: invite.token, email });
  const fields = {
    slug: "catalog-qa", name: "Katalog", endpointPath: "/catalog",
    criticality: "P0", healthStatus: "DEGRADED", description: "Layanan katalog",
  };
  const { item } = await call("services", 201, token, fields);
  const path = "services/" + item.id + "/archive";
  const report = { serviceSlug: fields.slug, title: "Katalog lambat", description: "Pencarian lambat" };
  const publicPath = "status?projectId=" + user.projectId;
  const publicReport = { ...report, projectId: user.projectId, reporterName: "Klien" };
  const { key } = await call("team/webhook", 200, token, undefined, "POST");
  const webhook = { "x-webhook-key": key };
  await call(path, 403, dev.token, { archived: true }, "PATCH");
  await call(path, 404, other.token, { archived: true }, "PATCH");
  const incident = (await call("incidents/report", 201, token, report)).item;
  assert.equal(incident.affectedRequests, null);
  await call(path, 409, token, { archived: true }, "PATCH");
  await call("incidents/" + incident.id, 404, other.token);
  const actionsConfig = { createGithubIssue: false, updateStatusPage: true, sendClientEmail: false };
  await db.update(incidents).set({ status: "WAITING_APPROVAL" }).where(eq(incidents.id, incident.id));
  const [approval] = await db.insert(approvalRequests).values({
    incidentId: incident.id, actionsConfig, githubIssueTitle: "Katalog", githubIssueBody: "Gangguan",
    statusPageDraft: "Pencarian sedang lambat.", clientEmailDraft: "Kami sedang menangani gangguan.",
  }).returning();
  const detail = "incidents/" + incident.id;
  assert.equal((await call(detail, 200, token)).item.suggestedHealth, "OUTAGE");
  await call(detail + "/investigate?mode=external", 403, token, undefined, "POST");
  await call(detail + "/investigate", 409, token, undefined, "POST");
  const approve = "approvals/" + approval.id + "/approve";
  await call(approve, 403, dev.token, { targetHealth: "DEGRADED" });
  await call(approve, 422, token, { statusPageState: "RESOLVED" });
  await call(approve, 400, token, { statusPageState: "IDENTIFIED", actionsConfig: { ...actionsConfig, updateStatusPage: false } });
  await call(approve, 422, token, { targetHealth: "OPERATIONAL" });
  await call(approve, 400, token, { actionsConfig: { ...actionsConfig, updateStatusPage: false } });
  const attempts = await Promise.all([url, second ?? url].map((base) => fetch(base + "/api/" + approve, {
    method: "POST", headers: { ...bearer(token), "content-type": "application/json" },
    body: JSON.stringify({ targetHealth: "DEGRADED" }),
  })));
  assert.deepEqual(attempts.map((r) => r.status).sort(), [200, 409]);
  const published = await call(publicPath, 200);
  assert.equal(published.services[0].healthStatus, "DEGRADED");
  assert.equal(published.updates.length, 1);
  assert.equal(published.updates[0].state, "INVESTIGATING");
  assert.equal(published.updates[0].causeConfirmed, false);
  assert.equal((await call(detail, 200, token)).item.approvalRequests[0].externalRefs.publishedHealth, "DEGRADED");
  await call(path, 409, token, { archived: true }, "PATCH");
  const another = (await call("incidents/report", 201, token, { ...report, affectedRequests: 0 })).item;
  assert.equal(another.affectedRequests, 0);
  await db.update(incidents).set({ status: "WAITING_APPROVAL" }).where(eq(incidents.id, another.id));
  const [secondApproval] = await db.insert(approvalRequests).values({
    incidentId: another.id, actionsConfig, githubIssueTitle: "Katalog", githubIssueBody: "Gangguan",
    statusPageDraft: "Penyebab ditemukan.", clientEmailDraft: "Kami sedang menangani gangguan.",
  }).returning();
  await call("approvals/" + secondApproval.id + "/approve", 200, token, {
    statusPageState: "IDENTIFIED", targetHealth: "DEGRADED",
  });
  const confirmed = (await call(publicPath, 200)).updates[0];
  assert.equal(confirmed.state, "IDENTIFIED");
  assert.equal(confirmed.causeConfirmed, true);
  await call("incidents/" + another.id + "/resolve", 200, token, {
    confirmUnverified: true, overrideReason: "Pemeriksaan manual pada insiden kedua",
  });
  assert.equal((await call(publicPath, 200)).services[0].healthStatus, "DEGRADED");
  await call(detail + "/resolve", 200, token, {
    confirmUnverified: true, overrideReason: "Pemeriksaan manual di lingkungan uji", saveAsRunbook: true,
  });
  await call(path, 200, token, { archived: true }, "PATCH");
  await call(path, 200, token, { archived: true }, "PATCH");
  assert.equal((await call("services", 200, token)).items.length, 0);
  assert.equal((await call(publicPath, 200)).services.length, 0);
  assert.equal((await call("services/archived", 200, token)).items[0].id, item.id);
  await call("services/archived", 403, dev.token);
  await call("services", 409, token, fields);
  await call("incidents/report", 422, token, report);
  await call("incidents/report", 422, undefined, report, "POST", webhook);
  await call("status/report", 422, undefined, publicReport);
  await call("team/webhook/" + item.id, 404, token);
  assert.equal((await call(detail, 200, token)).item.service.id, item.id);
  assert.equal((await call("runbooks", 200, token)).items[0].serviceId, item.id);
  assert.equal((await call("audit-logs?incidentId=" + incident.id, 200, token)).archivedRunbooks, 1);
  await call(path, 200, token, { archived: false }, "PATCH");
  assert.equal((await call(publicPath, 200)).services[0].id, item.id);
  await call("incidents/report", 201, undefined, report, "POST", webhook);
  await call("status/report", 201, undefined, publicReport);
  const audit = await call("audit-logs", 200, token);
  assert.equal(audit.archivedRunbooks, 1);
  assert.equal(audit.items.filter((row: { action: string }) => row.action === "APPROVAL_EXECUTED").length, 2);
  for (const action of ["SERVICE_ARCHIVED", "SERVICE_RESTORED"]) {
    assert.equal(audit.items.filter((row: { action: string }) => row.action === action).length, 1);
  }
});

test("concurrent archive and report cannot leave active incidents on an archived service", {
  skip: !enabled || !second,
}, async () => {
  localOnly();
  const { token } = await signup();
  const { item } = await call("services", 201, token, {
    slug: "cetak", name: "Percetakan", endpointPath: "/print", criticality: "P1", description: "Cetak buku",
  });
  const headers = { ...bearer(token), "content-type": "application/json" };
  const [archive, report] = await Promise.all([
    fetch(url + "/api/services/" + item.id + "/archive", {
      method: "PATCH", headers, body: JSON.stringify({ archived: true }),
    }),
    fetch(second + "/api/incidents/report", {
      method: "POST", headers,
      body: JSON.stringify({ serviceSlug: item.slug, title: "Gagal cetak", description: "Kertas habis" }),
    }),
  ]);
  assert.ok((archive.status === 409 && report.status === 201) || (archive.status === 200 && report.status === 422));
  assert.equal((await call("incidents", 200, token)).items.length, archive.ok ? 0 : 1);
});

test("two API instances share the 15/minute invitation quota", { skip: !enabled || !second }, async () => {
  localOnly();
  const { token } = await signup();
  const responses = await Promise.all(Array.from({ length: 18 }, (_, index) =>
    fetch((index % 2 ? second : url) + "/api/team/invitations", {
      method: "POST", headers: { ...bearer(token), "content-type": "application/json" },
      body: JSON.stringify({ email: randomUUID() + "@example.test" }),
    }),
  ));
  assert.equal(responses.filter((res) => res.status === 200).length, 15);
  const limited = responses.filter((res) => res.status === 429);
  assert.equal(limited.length, 3);
  for (const res of limited) {
    const retry = Number(res.headers.get("retry-after"));
    assert.ok(retry >= 1 && retry <= 60);
  }
});
