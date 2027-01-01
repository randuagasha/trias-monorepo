import assert from "node:assert/strict";
import { test } from "node:test";
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { getDatabase } from "./src/db";
import { passwordResets } from "./src/db/schema";
import { issuePasswordReset } from "./src/modules/auth/recovery";
import app from "./src/index";

test("password reset expires, works once, revokes sessions and respects account boundaries", {
  skip: process.env.TRIASE_TEST_RECOVERY !== "true",
}, async () => {
  const target = new URL(process.env.DATABASE_URL!);
  assert.ok(["localhost", "127.0.0.1"].includes(target.hostname));
  assert.ok(!process.env.SMTP_HOST && process.env.TRIASE_DEMO_MODE !== "true");
  const { db } = getDatabase();
  const email = randomUUID() + "@example.test";
  const original = "Q9!" + randomUUID();
  const password = "Z4!" + randomUUID();
  const call = (path: string, body?: object, bearer?: string) => app.handle(new Request("http://localhost/api/auth/" + path, {
    method: body ? "POST" : "GET",
    headers: { "content-type": "application/json", ...(bearer && { Authorization: "Bearer " + bearer }) },
    body: body && JSON.stringify(body),
  }));
  const signup = await call("register", { projectName: "QA Recovery", name: "Operator", email, password: original });
  assert.equal(signup.status, 201);
  const first = await signup.json();
  const second = await (await call("login", { email, password: original })).json();

  assert.equal((await call("forgot-password", {email})).status, 503);
  assert.equal(await issuePasswordReset("missing" + email), null);
  const expired = await issuePasswordReset(email);
  assert.ok(expired);
  assert.equal(await issuePasswordReset(email), null);
  await db.update(passwordResets).set({ requestedAt: new Date(0), expiresAt: new Date(1) })
    .where(eq(passwordResets.userId, first.user.id));
  assert.equal((await call("reset-password", { token: expired.token, password })).status, 400);
  const link = await issuePasswordReset(email);
  assert.ok(link);
  const token = link.token;
  const [row] = await db.select().from(passwordResets).where(eq(passwordResets.userId, first.user.id));
  assert.ok(!JSON.stringify(row).includes(token));
  assert.equal((await call("reset-password", { token, password: "weakpassword" })).status, 400);
  assert.equal((await call("me", undefined, first.token)).status, 200);
  const concurrent = await Promise.all([1, 2].map(() => call("reset-password", { token, password })));
  assert.deepEqual(concurrent.map(res => res.status).sort(), [200, 400]);
  for (const s of [first, second]) assert.equal((await call("me", undefined, s.token)).status, 401);
  assert.equal((await call("login", { email, password: original })).status, 401);
  const current = await (await call("login", { email, password })).json();
  assert.equal(current.user.id, first.user.id);
  const outstanding = await issuePasswordReset(email);
  assert.ok(outstanding);
  const next = "S8!" + randomUUID();
  assert.equal((await call("change-password", { currentPassword: original, password: next }, current.token)).status, 400);
  assert.equal((await call("change-password", { currentPassword: password, password: next }, current.token)).status, 200);
  assert.equal((await call("me", undefined, current.token)).status, 401);
  assert.equal((await call("reset-password", { token: outstanding.token, password })).status, 400);
  assert.equal((await call("login", { email, password: next })).status, 200);
});
