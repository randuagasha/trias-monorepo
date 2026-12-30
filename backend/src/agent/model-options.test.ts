import assert from "node:assert/strict";
import { test } from "node:test";
import { parseRouterModels, investigationOptions, getExternalModel, resolveInvestigationSelection } from "./model-options";

const configured = JSON.stringify({
  "deepseek-v4.1-flash": { id: "test-provider/deepseek", reasoningEfforts: ["high", "xhigh", "unsupported"] },
});

test("lists seven external presets and only opted-in API models", () => {
  const options = investigationOptions(configured);
  assert.equal(options.external.length, 7);
  assert.deepEqual(options.automatic, [{ key: "deepseek-v4.1-flash", label: "DeepSeek V4.1 Flash", efforts: ["high", "xhigh"] }]);
  assert.deepEqual(investigationOptions("malformed").automatic, []);
});

test("keeps the old default and rejects unconfigured IDs and levels", () => {
  assert.deepEqual(resolveInvestigationSelection("automatic", undefined, undefined, configured), { ok: true });
  assert.equal(resolveInvestigationSelection("automatic", "test-provider/deepseek", undefined, configured).ok, false);
  assert.equal(resolveInvestigationSelection("automatic", "deepseek-v4.1-flash", "low", configured).ok, false);
  assert.equal(resolveInvestigationSelection("automatic", "deepseek-v4.1-flash", "max", configured).ok, false);
  assert.deepEqual(resolveInvestigationSelection("automatic", "deepseek-v4.1-flash", "xhigh", configured),
    { ok: true, selection: { model: "test-provider/deepseek", effort: "xhigh" } });
});

test("routes a Go preference to the external task instead of an API model", () => {
  const external = resolveInvestigationSelection("external", "qwen-4-max", "low", "{}");
  assert.deepEqual(external, { ok: true, selection: { model: "qwen-4-max", effort: "low" } });
  assert.equal(getExternalModel(external.ok ? external.selection?.model : undefined)?.cliId, "Qwen/Qwen4-Max");
  assert.equal(resolveInvestigationSelection("automatic", "qwen-4-max", "low", "{}").ok, false);
});

test("labels the default without exposing provider IDs", () => {
  const options = investigationOptions(configured, "test-provider/deepseek");
  assert.equal(options.defaultKey, "deepseek-v4.1-flash");
  assert.equal(options.defaultLabel, "DeepSeek V4.1 Flash");
  assert.equal(JSON.stringify(options).includes("test-provider"), false);
  assert.equal(investigationOptions("{}", "provider/GLM-5.3").defaultLabel, "GLM-5.3");
  assert.equal(investigationOptions("{}", "private-alias").defaultLabel, "Model utama");
});

test("router validates IDs and levels against the current catalog", () => {
  const models = parseRouterModels([
    { id: "test/alpha", thinking_levels: ["max", "none", "minimal", "unknown"] },
    { id: "test/beta", thinking_levels: ["high"], capabilities: { thinkingEffortSupported: false } },
    { id: "test/gamma" }, { id: "invalid id" }, null,
  ]);
  const options = investigationOptions(models, "test/alpha");
  assert.equal(options.automatic.length, 3);
  assert.deepEqual(options.automatic.map(m => m.efforts), [["none", "minimal", "max"], [], []]);
  const key = models[0]!.key;
  assert.deepEqual(resolveInvestigationSelection("automatic", key, "max", models),
    { ok: true, selection: { model: "test/alpha", effort: "max" } });
  assert.equal(resolveInvestigationSelection("automatic", key, "high", models).ok, false);
  assert.equal(resolveInvestigationSelection("automatic", "test/alpha", undefined, models).ok, false);
  assert.equal(resolveInvestigationSelection("automatic", key, "max", []).ok, false);
});

test("manual API choices are isolated from the external catalog and reject unlisted models", () => {
  const keys = ["kimi-k3.2-flash", "deepseek-v4-pro", "kimi-k3.1-pro"];
  const config = JSON.stringify(Object.fromEntries(keys.map(key => [
    key, { id: "provider/" + key, reasoningEfforts: ["none", "low", "medium", "high", "xhigh", "max"] },
  ])));
  const options = investigationOptions(config, "provider/deepseek-v4-pro");
  assert.equal(options.defaultKey, "deepseek-v4-pro");
  assert.deepEqual(options.automatic.map(model => model.key), keys);
  assert.equal(options.external.length, 7);
  for (const key of keys) {
    assert.deepEqual(resolveInvestigationSelection("automatic", key, "max", config),
      { ok: true, selection: { model: "provider/" + key, effort: "max" } });
    assert.equal(resolveInvestigationSelection("automatic", key, "minimal", config).ok, false);
    assert.equal(resolveInvestigationSelection("external", key, "high", config).ok, false);
  }
  assert.equal(resolveInvestigationSelection("automatic", "glm-5.3", "high", config).ok, false);
});
