import assert from "node:assert/strict";
import { test } from "node:test";
import { randomUUID } from "node:crypto";

// Opt in only on a disposable instance. This creates two projects and leaves audit evidence.
const url = process.env.TRIASE_TEST_API_URL;
const suffix = randomUUID();
const password = "Qa!" + randomUUID() + "9";
const bearer = (token: string) => ({ Authorization: "Bearer " + token });
const keyHeader = (key: string) => ({ "x-webhook-key": key });

async function call(path: string, status: number, headers: Record<string, string> = {}, body?: unknown, method = body ? "POST" : "GET") {
  const res = await fetch(url + "/api/" + path, {
    headers: { "Content-Type": "application/json", ...headers },
    method, body: body ? JSON.stringify(body) : undefined,
  });
  assert.equal(res.status, status, method + " " + path + " returned " + res.status);
  return res.json();
}

test("webhook self-service, tenant isolation, retries, rotation and revocation", { skip: !url }, async () => {
  assert.match(url!, /^http:\/\/(localhost|127\.0\.0\.1):\d+$/);
  async function setup(prefix: string) {
    const session = await call("auth/register", 201, {}, {
      projectName: "QA " + prefix, name: "Penguji", email: prefix + suffix + "@example.test", password,
    });
    const auth = bearer(session.token);
    assert.equal(session.user.role, "TECH_LEAD");
    const { item } = await call("services", 201, auth, {
      name: "Checkout API", slug: "checkout-api", criticality: "P1", description: "Pembayaran", endpointPath: "/checkout",
    });
    const { key } = await call("team/webhook", 200, auth, undefined, "POST");
    return { auth, key, serviceId: item.id };
  }

  const a = await setup("alpha");
  const b = await setup("beta");
  const email = "dev" + suffix + "@example.test";
  const invite = await call("team/invitations", 200, a.auth, { email });
  const dev = await call("auth/register", 201, {}, { email, password, name: "Developer", inviteToken: invite.token });
  assert.equal(dev.user.role, "DEVELOPER");
  await call("team/webhook", 403, bearer(dev.token), undefined, "POST");
  await call("team/webhook", 403, bearer(dev.token), undefined, "DELETE");
  const statusPath = "team/webhook/" + a.serviceId;
  await call(statusPath, 404, b.auth);
  const report = { title: "Checkout gagal", description: "Total pembayaran negatif", serviceSlug: "checkout-api", eventId: suffix };
  const path = "incidents/report";
  await call(path, 401, {}, report);
  await call(path, 401, { ...a.auth, ...keyHeader("invalid") }, report);
  await call(path, 401, { ...a.auth, ...keyHeader(b.key) }, { ...report, testOnly: true });
  const headers = keyHeader(a.key);
  await call(path, 422, headers, { ...report, serviceSlug: undefined });
  await call(path, 422, headers, { ...report, serviceSlug: "missing" });
  await call(path, 422, headers, { ...report, title: "   " });
  const probe = await call(path, 200, { ...a.auth, ...headers }, { ...report, testOnly: true });
  assert.equal(probe.testOnly, true);
  const evidence = await call(statusPath, 200, bearer(dev.token));
  assert.ok(evidence.testedAt);
  assert.equal(evidence.report, null);
  assert.equal((await call("incidents", 200, a.auth)).items.length, 0);

  const send = () => fetch(url + "/api/" + path, {
    method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(report),
  });
  const results = await Promise.all([send(), send()]);
  assert.deepEqual(results.map(r => r.status).sort(), [200, 201]);
  const [one, two] = await Promise.all(results.map(r => r.json()));
  assert.ok(one.item.code);
  assert.equal(one.item.code, two.item.code);
  await call(path, 409, headers, { ...report, title: "Konflik" });
  assert.equal((await call("incidents", 200, a.auth)).items.length, 1);
  assert.equal((await call("incidents", 200, b.auth)).items.length, 0);
  const other = await call(path, 201, keyHeader(b.key), report);
  assert.notEqual(other.item.id, one.item.id);
  assert.equal((await call(statusPath, 200, a.auth)).report.code, one.item.code);
  const audit = await call("audit-logs", 200, a.auth);
  assert.ok(!JSON.stringify(audit).includes(a.key));
  assert.equal(audit.items.filter((row: {action: string}) => row.action === "INCIDENT_REPORTED").length, 1);

  const rotated = await call("team/webhook", 200, a.auth, undefined, "POST");
  await call(path, 401, headers, report);
  const reset = await call(statusPath, 200, a.auth);
  assert.equal(reset.report, null);
  assert.equal(reset.testedAt, null);
  await call(path, 200, keyHeader(rotated.key), { ...report, testOnly: true });
  if (process.env.TRIASE_TEST_LIMITS === "true") {
    await call(path, 429, keyHeader(rotated.key), { ...report, eventId: "limited" });
    const res = await fetch(url + "/api/incidents/" + one.item.id + "/investigate", { method: "POST", headers: a.auth });
    assert.match(await res.text(), /Kuota investigasi/);
    assert.equal((await call("incidents", 200, a.auth)).items[0].status, "OPEN");
  }
  await call("team/webhook", 200, a.auth, undefined, "DELETE");
  await call(path, 401, keyHeader(rotated.key), report);
  assert.equal((await call(statusPath, 200, a.auth)).hasKey, false);
  await call("status/report", 201, {}, { projectId: dev.user.projectId, reporterName: "Klien", title: "Masalah layanan", description: "Layanan tidak merespons." });
});
