import assert from "node:assert/strict";
import { test } from "node:test";
import { suggestPublicationHealth } from "./service";

test("severity suggests a publication state without silently downgrading an outage", () => {
  assert.equal(suggestPublicationHealth("P0", "DEGRADED"), "OUTAGE");
  assert.equal(suggestPublicationHealth("P1", "OUTAGE"), "OUTAGE");
  assert.equal(suggestPublicationHealth("P2", "OPERATIONAL"), "DEGRADED");
});
