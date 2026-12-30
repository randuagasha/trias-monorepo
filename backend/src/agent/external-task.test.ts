import assert from "node:assert/strict";
import { test } from "node:test";
import { sandboxSourcePath } from "../lib/pr-draft";
import { validateExternalResult } from "./external-task";

const snapshot = { path: "src/services/pricing.ts", content: "return total;", sha: "a".repeat(40) };
const prDraft = {
  title: "Batasi diskon",
  body: "Cegah total negatif.",
  targetFilePath: snapshot.path,
  updatedFileContent: "return Math.max(0, total);",
  testFilePath: "tests/regression-tr-001-che.test.ts",
  testFileContent: 'import {test, expect} from "bun:test"; test("diskon", () => expect(total(10,[20])).toBe(0));',
};
const result = {
  incidentCode: "TR-001-CHE", taskId: "active", severity: "P1", confidence: 91,
  rootCause: "Diskon berlebih", proposedPatch: "Batasi total", immediateMitigation: "Batasi kupon",
  githubIssueTitle: "Periksa diskon", githubIssueBody: "Total negatif",
  statusPageDraft: "Gangguan checkout", clientEmailDraft: "Kami sedang meninjau transaksi.",
  prDraft,
};

function validate(overrides: Record<string, unknown>, source: typeof snapshot | null = snapshot) {
  return validateExternalResult(JSON.stringify({ ...result, ...overrides }), "active", result.incidentCode, source);
}

test("extracts a source target only in allowed sandbox directories", () => {
  assert.equal(sandboxSourcePath("/app/" + snapshot.path), snapshot.path);
  for (const path of [null, ".env", "src/services/../secret.ts", "tests/a.ts", "src/services/.env.ts"]) {
    assert.equal(sandboxSourcePath(path), null);
  }
});

test("accepts a diagnosis and draft without trusting supplied approval settings", () => {
  const parsed = validate({ status: "EXECUTED", actionsConfig: { sendClientEmail: true } });
  assert.ok(parsed.ok);
  assert.deepEqual(parsed.draft, prDraft);
  assert.equal("actionsConfig" in parsed.diagnosis, false);
  assert.equal("status" in parsed.diagnosis, false);
});

test("rejects malformed, oversized, stale and mismatched results", () => {
  for (const raw of ["{", "null", "[]", " ".repeat(256 * 1024) + JSON.stringify(result)]) {
    assert.equal(validateExternalResult(raw, "active", result.incidentCode, snapshot).ok, false);
  }
  for (const invalid of [{ taskId: "old" }, { incidentCode: "other" }, { confidence: 101 },
    { confidence: -1 }, { severity: "P9" }, { rootCause: " " }, { statusPageDraft: "x".repeat(2001) }]) {
    assert.equal(validate(invalid).ok, false);
  }
});

test("rejects redirected writes, unchanged files and missing regression tests", () => {
  for (const invalid of [{ targetFilePath: "src/services/other.ts" }, { testFilePath: "tests/other.ts" },
    { updatedFileContent: snapshot.content }, { testFileContent: "placeholder" }]) {
    assert.equal(validate({ prDraft: { ...prDraft, ...invalid } }).ok, false);
  }
});

test("without a snapshot only a diagnosis can be imported", () => {
  assert.equal(validate({}, null).ok, false);
  assert.equal(validate({ prDraft: null }, null).ok, true);
  assert.equal(validate({ prDraft: null }).ok, false);
});
