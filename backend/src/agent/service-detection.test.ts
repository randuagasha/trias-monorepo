import assert from "node:assert/strict";
import { test } from "node:test";
import { parseStackTraceTool, queryServiceRegistryTool } from "./tools";

const registry = [
  { id: "a", slug: "catalog-v2", name: "Katalog Buku", endpointPath: "/v2/books" },
  { id: "b", slug: "billing-svc", name: "Penagihan", endpointPath: "/pay" },
].map((service) => ({ ...service, criticality: "P2" as const, healthStatus: "OPERATIONAL" as const, description: "" }));

test("service hints match only registered identifiers, exact paths or complete names", () => {
  const hints = (title: string) => parseStackTraceTool({ title, description: "", registry }).serviceHints;
  assert.deepEqual(hints("Email SMTP gateway timeout"), []);
  assert.deepEqual(hints("GET /v2/books?limit=5"), ["catalog-v2"]);
  assert.deepEqual(hints("KATALOG BUKU gagal"), ["catalog-v2"]);
  assert.deepEqual(hints("GET /payments failed"), []);
  assert.deepEqual(hints("billing-svc: error"), ["billing-svc"]);
  assert.deepEqual(hints("catalog-v2 and billing-svc"), []);
  assert.deepEqual(hints("not-billing-svc"), []);
  const snapshot = queryServiceRegistryTool({ registry, serviceId: "a", serviceHints: ["billing-svc"] });
  assert.equal(snapshot.matchedService?.id, "a");
});
