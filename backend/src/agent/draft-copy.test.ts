import assert from "node:assert/strict";
import { test } from "node:test";
import { localizeDraft } from "./draft-copy";

test("drafts explain the source and service condition in Indonesian", () => {
  assert.equal(localizeDraft("Sumber: CLIENT_REPORT. Status: DEGRADED."),
    "Sumber: laporan pelanggan. Status: layanan terganggu.");
  assert.equal(localizeDraft("OUTAGE → OPERATIONAL"), "layanan tidak tersedia → layanan normal");
});

test("drafts preserve code snippets, URLs and unrelated identifiers", () => {
  const technical = ["`CLIENT_REPORT`", "```ts", 'const state = "DEGRADED";', "```",
    "https://example.test/OUTAGE", "WEBHOOK_KEY"].join("\n");
  assert.equal(localizeDraft(technical), technical);
});
