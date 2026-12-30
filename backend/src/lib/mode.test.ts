import assert from "node:assert/strict";
import { test } from "node:test";
import { databaseForMode, isDemo } from "./mode";

const production = "postgres://localhost/triase";
const demo = "postgres://localhost/triase_demo";
const env = { DATABASE_URL: production, DEMO_DATABASE_URL: demo, TRIASE_DEMO_MODE: "true" };

test("production ignores demo credentials and does not opt in by default", () => {
  assert.equal(isDemo({}), false);
  assert.equal(databaseForMode({ DEMO_DATABASE_URL: demo }), undefined);
  assert.equal(databaseForMode({ ...env, VERCEL_ENV: "production" }), production);
});

test("demo requires a separate database with the demo suffix", () => {
  assert.equal(databaseForMode(env), demo);
  assert.throws(() => databaseForMode({ ...env, DEMO_DATABASE_URL: "" }));
  assert.throws(() => databaseForMode({ ...env, DEMO_DATABASE_URL: production }));
  assert.throws(() => databaseForMode({ ...env, DATABASE_URL: demo + "?sslmode=require" }));
});
