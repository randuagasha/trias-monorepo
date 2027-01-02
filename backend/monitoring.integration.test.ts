import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { eq } from "drizzle-orm";
import app from "./src/index";
import { getDatabase } from "./src/db";
import { agentSteps, auditLogs, incidents } from "./src/db/schema";
import { classifyAiError } from "./src/agent/ai-client";

test("AI errors discard provider details", () => {
  for (const error of [new Error("private"), new SyntaxError("private"), new DOMException("private", "TimeoutError")]) {
    assert.doesNotMatch(classifyAiError(error).message, /private/);
  }
  assert.equal(classifyAiError(new DOMException("private", "TimeoutError")).reason, "timeout");
});

test("monitoring is scoped, redacted, time bounded and restricted to leads", {
  skip: process.env.TRIASE_TEST_MONITORING !== "true",
}, async () => {
  const url = new URL(process.env.DATABASE_URL!);
  assert.ok(["127.0.0.1", "localhost"].includes(url.hostname) && url.pathname.endsWith("_test"));
  assert.ok(!process.env.SMTP_HOST && !process.env.AI_API_KEY && process.env.TRIASE_DEMO_MODE !== "true");
  const { db } = getDatabase();
  const suffix = randomUUID();
  const profile = { name: "Test QA", password: "Qa!8" + randomUUID() };
  const address = (id: string) => id + suffix + "@example.test";
  async function request(path: string, code: number, token?: string, body?: object, key?: string) {
    const response = await app.handle(new Request("http://localhost/api/" + path, {
      method: body ? "POST" : "GET",
      headers: { "content-type": "application/json", ...(key && { "x-webhook-key": key }),
        ...(token && { authorization: "Bearer " + token }) },
      body: body && JSON.stringify(body),
    }));
    assert.equal(response.status, code, path);
    return response;
  }
  const signup = async (id: string) => (await request("auth/register", 201, undefined, {
    email: address(id), ...profile, projectName: "QA " + id,
  })).json();
  const a = await signup("alpha");
  const b = await signup("bravo");
  const { token } = await (await request("team/invitations", 200, a.token, { email: address("dev") })).json();
  const dev = await (await request("auth/register", 201, undefined, {
    ...profile, inviteToken: token, email: address("dev"),
  })).json();
  const path = "audit-logs/integrations";
  const summary = async (auth: string) => (await request(path, 200, auth)).json();
  await request(path, 401);
  await request(path, 403, dev.token);

  await request("services", 201, a.token, {
    slug: "shop", name: "Shop", description: "Shop QA", endpointPath: "/shop", criticality: "P1",
  });
  const { key } = await (await request("team/webhook", 200, a.token, {})).json();
  const report = { title: "Checkout failed", serviceSlug: "shop", description: "private-" + suffix };
  await request("incidents/report", 401, undefined, report, "unknown");
  await request("incidents/report", 422, undefined, { ...report, serviceSlug: "missing" }, key);
  await request("incidents/report", 422, undefined, { title: "x" }, key);
  const { item } = await (await request("incidents/report", 201, undefined, report, key)).json();
  const sse = await request("incidents/" + item.id + "/investigate", 200, dev.token, {});
  assert.match(sse.headers.get("cache-control") ?? "", /private, no-store, no-cache, no-transform/);
  assert.match(sse.headers.get("content-type") ?? "", /text\/event-stream/);
  const stream = await sse.text();
  assert.match(stream, /Indikasi layanan: shop/);
  assert.doesNotMatch(stream, /checkout-api/);
  assert.match(stream, /event: error/);
  assert.doesNotMatch(stream, /AI_API_KEY|Failed query/);

  // Closed local SMTP port exercises the real transport without contacting a recipient.
  const before = { ...process.env };
  try {
    Object.assign(process.env, {
      SMTP_HOST: "127.0.0.1", SMTP_PORT: "1", SMTP_SECURITY: "none", SMTP_USER: "", SMTP_PASS: "",
      SMTP_FROM_EMAIL: "qa@example.test", FRONTEND_URL: "http://localhost:3000",
    });
    await request("auth/forgot-password", 200, undefined, { email: address("alpha") });
  } finally {
    for (const name of ["SMTP_HOST", "SMTP_PORT", "SMTP_SECURITY", "SMTP_USER", "SMTP_PASS", "SMTP_FROM_EMAIL", "FRONTEND_URL"]) {
      if (before[name] === undefined) delete process.env[name];
      else process.env[name] = before[name];
    }
  }
  const expired = new Date(Date.now() - 25 * 3600_000);
  await db.insert(auditLogs).values({ projectId: a.user.projectId, action: "INTEGRATION_FAILED",
    actorRole: "SYSTEM", createdAt: expired, metadata: { channel: "ai", reason: "quota" } });
  await db.update(incidents).set({ status: "INVESTIGATING", updatedAt: expired }).where(eq(incidents.id, item.id));
  const result = await summary(a.token);
  assert.equal(result.recoveryConfigured, false);
  assert.deepEqual(result.counts, { webhook: 2, email: 1, ai: 1 });
  assert.equal(result.pending[0].id, item.id);
  assert.equal(result.recent.length, 4);
  for (const secret of [key, suffix, dev.token, a.token, report.description]) {
    assert.ok(!JSON.stringify(result).includes(secret));
  }
  assert.doesNotMatch(await (await request("audit-logs", 200, dev.token)).text(), /INTEGRATION_FAILED/);
  const other = await summary(b.token);
  assert.deepEqual(other.counts, { webhook: 0, email: 0, ai: 0 });
  assert.equal(other.pending.length, 0);
  assert.equal(other.recent.length, 0);
  await db.insert(agentSteps).values({ incidentId: item.id, toolName: "external_coding_agent", access: "read",
    stepOrder: 5, inputArgs: {}, outputSummary: "QA", status: "RUNNING", durationMs: 0 });
  assert.equal((await summary(a.token)).pending.length, 0);

  await request("services", 201, b.token, {
    slug: "foreign-mail", name: "Email", endpointPath: "/mail", criticality: "P1", description: "Kotak surat",
  });
  const missingService = await (await request("incidents/report", 201, a.token, {
    title: "Email gagal", description: "foreign-mail tidak tersedia",
  })).json();
  const isolated = await request("incidents/" + missingService.item.id + "/investigate", 200, dev.token, {});
  const trace = await isolated.text();
  assert.match(trace, /Indikasi layanan: belum teridentifikasi/);
  assert.doesNotMatch(trace, /notification-service|foreign-mail/);
});
