import assert from "node:assert/strict";
import { test } from "node:test";
import app from "../index";

test("invalid requests explain the field without echoing request data", async () => {
  const cases = [
    ["auth/login", { email: "invalid", password: "private-input" }, "alamat email"],
    ["auth/register", { projectName: "A", name: "Tester", email: "qa@example.test", password: "private-input" }, "Nama project"],
    ["status/report", { reporterName: "Tester", title: "x", description: "private-input" }, "3–180"],
    ["incidents/report", { title: "x", description: "private-input" }, "3–200"],
    ["team/invitations", { email: "private-input" }, "alamat email"],
  ] as const;

  for (const [path, body, hint] of cases) {
    const response = await app.handle(new Request("http://localhost/api/" + path, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
    }));
    assert.equal(response.status, 422, path);
    const text = await response.text();
    assert.ok(text.includes(hint), path);
    assert.ok(!text.includes("private-input"), path);
  }
});
