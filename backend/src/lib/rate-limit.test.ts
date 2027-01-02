import assert from "node:assert/strict";
import { test } from "node:test";
import { extractClientKey } from "./rate-limit";

test("only Vercel can supply a single validated client address", () => {
  const previous = process.env.VERCEL;
  const key = (ip: string) => extractClientKey(new Request("http://localhost", {
    headers: { "x-forwarded-for": "192.0.2.1", "x-real-ip": "192.0.2.2", "x-vercel-forwarded-for": ip },
  }));
  try {
    delete process.env.VERCEL;
    assert.equal(key("192.0.2.3"), "local");
    process.env.VERCEL = "1";
    assert.equal(key("192.0.2.3"), "192.0.2.3");
    assert.equal(key("2001:db8::3"), "2001:db8::3");
    assert.equal(key("192.0.2.1, 192.0.2.2"), "unknown");
    assert.equal(key(""), "unknown");
  } finally {
    if (previous === undefined) delete process.env.VERCEL;
    else process.env.VERCEL = previous;
  }
});
