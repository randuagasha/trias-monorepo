import assert from "node:assert/strict";
import { test } from "node:test";
import { checkDraftTarget, findDraftFrame } from "../lib/pr-draft";
import { parseStackTraceTool } from "./tools";

const gateway = "src/services/gateway.ts";
const pricing = "src/services/pricing.ts";
const trace = String.raw`GatewayTimeoutError: Upstream gateway timed out after 40ms
    at Timeout.callback (F:\Project Programming\shop\src\services\gateway.ts:22:22)
    at checkout (/app/src/services/pricing.ts:18:9)`;

test("TR-1011-EDG: gateway takes precedence over the unrelated pricing draft and evidence", () => {
  const parsed = parseStackTraceTool({ title: "Timeout", description: "Gateway", stackTrace: trace });
  assert.equal(parsed.filePath, gateway);
  assert.equal(parsed.lineNumber, 22);
  assert.equal(checkDraftTarget(trace, pricing, pricing).mismatch, true);
  assert.equal(checkDraftTarget(trace, gateway, pricing).mismatch, true);
  assert.equal(checkDraftTarget(trace, pricing, gateway).mismatch, true);
  assert.equal(checkDraftTarget(trace, gateway, gateway).mismatch, false);
});

test("skips dependency and runtime frames, preserving path case and exact directories", () => {
  const stack = [
    "at processTicksAndRejections (node:internal/process/task_queues:95:5)",
    "at library (/app/node_modules/cart/src/services/pricing.ts:44:3)",
    "at main (/app/src/index.ts:9:2)",
    "at run (file:///app/src/workers/settlePayment.ts:3:6)",
  ].join("\n");
  assert.deepEqual(findDraftFrame(stack), { path: "src/workers/settlePayment.ts", line: 3 });
  assert.equal(findDraftFrame("at /app/src/db/pool.ts:3")?.path, "src/db/pool.ts");
  assert.equal(findDraftFrame("at ./src/services/pricing.ts:4:3")?.path, pricing);
});

test("no safe location means no Draft PR even if evidence and draft agree", () => {
  for (const stack of [null, "", "at gateway.ts:22:3", "at tests/pricing.ts:8:2",
    "at src/services/../private.ts:1:2", "at src/services/.env.ts:3:4"]) {
    assert.equal(findDraftFrame(stack), null);
    assert.equal(checkDraftTarget(stack, pricing, pricing).mismatch, true);
  }
});
