import assert from "node:assert/strict";
import { test } from "node:test";
import { countArchivedRunbooks } from "./service";

test("archive counter handles past resolutions and explicit events without double counting", () => {
  const resolved = { action: "INCIDENT_RESOLVED", incidentId: "a", metadata: { runbookId: "r1" }, id: "1" };
  const archived = { ...resolved, id: "2", action: "RUNBOOK_ARCHIVED" };
  assert.equal(countArchivedRunbooks([
    resolved, archived, { ...archived, metadata: {} },
    { ...resolved, incidentId: "b", metadata: { runbookId: null } },
    { ...archived, incidentId: "c", metadata: {} },
    { ...resolved, action: "INCIDENT_REPORTED", metadata: { runbookId: "ignored" } },
  ]), 2);
});
