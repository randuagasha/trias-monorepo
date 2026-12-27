import type { IncidentRecoveryCheck, PricingRecovery } from "../types/incident";

const TARGET_PATH = "/health";
const TOTAL_SAMPLES = 3;
const SAMPLE_TIMEOUT_MS = 5_000;

type ProbeResult = Omit<IncidentRecoveryCheck, "prStatus">;

function getHealthUrl(): URL {
  const base = new URL(process.env.SANDBOX_BASE_URL?.trim() || "http://localhost:4100");
  if (
    !["http:", "https:"].includes(base.protocol) ||
    base.username || base.password || base.search || base.hash
  ) {
    throw new Error("Invalid sandbox base URL");
  }

  return new URL(TARGET_PATH, base);
}

export async function probeSandboxHealth(): Promise<ProbeResult> {
  let url: URL;
  try {
    url = getHealthUrl();
  } catch {
    return {
      status: "FAILED",
      checkedAt: new Date().toISOString(),
      targetPath: TARGET_PATH,
      httpStatus: null,
      avgLatencyMs: null,
      totalSamples: TOTAL_SAMPLES,
      passedSamples: 0,
      summary: "Health check could not start.",
      error: "Invalid SANDBOX_BASE_URL configuration.",
    };
  }

  let passedSamples = 0;
  let httpStatus: number | null = null;
  const latencies: number[] = [];
  const errors: string[] = [];

  for (let sample = 1; sample <= TOTAL_SAMPLES; sample += 1) {
    const startedAt = performance.now();
    try {
      const response = await fetch(url, {
        method: "GET",
        redirect: "manual",
        cache: "no-store",
        signal: AbortSignal.timeout(SAMPLE_TIMEOUT_MS),
      });
      httpStatus = response.status;
      latencies.push(performance.now() - startedAt);

      if (response.ok) {
        passedSamples += 1;
      } else {
        errors.push(`Sample ${sample}: HTTP ${response.status}.`);
      }
      await response.body?.cancel().catch(() => undefined);
    } catch (error) {
      const timedOut = error instanceof Error && ["TimeoutError", "AbortError"].includes(error.name);
      errors.push(`Sample ${sample}: ${timedOut ? "timed out" : "target did not respond"}.`);
    }
  }

  const passed = passedSamples === TOTAL_SAMPLES;
  const avgLatencyMs = latencies.length
    ? Math.round(latencies.reduce((sum, latency) => sum + latency, 0) / latencies.length)
    : null;

  return {
    status: passed ? "PASSED" : "FAILED",
    checkedAt: new Date().toISOString(),
    targetPath: TARGET_PATH,
    httpStatus,
    avgLatencyMs,
    totalSamples: TOTAL_SAMPLES,
    passedSamples,
    summary: `${passedSamples}/${TOTAL_SAMPLES} health requests passed.`,
    error: errors.length ? errors.join(" ") : null,
  };
}

const pricingCases = [
  { discount: 20_000, expected: 80_000 },
  { discount: 100_000, expected: 0 },
  { discount: 150_000, expected: 0 },
];

function parsePricingCase(value: unknown, index: number) {
  if (!value || typeof value !== "object") return null;
  const { discount, expected, actual, error, passed } = value as Record<string, unknown>;
  const scenario = pricingCases[index];
  if (discount !== scenario.discount || expected !== scenario.expected) return null;
  if (actual === null) {
    if (error !== "RangeError" && error !== "Calculation failed") return null;
  } else if (typeof actual !== "number" || !Number.isFinite(actual) || error !== null) {
    return null;
  }
  if (passed !== (actual === expected)) return null;
  return { ...scenario, actual, error };
}

export async function probePricing(): Promise<PricingRecovery> {
  const targetPath = "/health/checks/pricing";
  let httpStatus: number | null = null;
  const unavailable = (error: string): PricingRecovery => ({
    targetPath, checkedAt: new Date().toISOString(), httpStatus, status: "UNVERIFIED", cases: [], error,
  });
  try {
    const url = new URL(targetPath, getHealthUrl());
    const response = await fetch(url, {
      redirect: "manual",
      cache: "no-store",
      signal: AbortSignal.timeout(SAMPLE_TIMEOUT_MS),
    });
    httpStatus = response.status;
    if ((httpStatus !== 200 && httpStatus !== 503) ||
        !response.headers.get("content-type")?.includes("application/json")) {
      await response.body?.cancel();
      return unavailable("Pricing endpoint unavailable.");
    }
    const body = await response.json();
    const invalid = "Unexpected pricing check response.";
    if (body?.subtotal !== 100_000 || !Array.isArray(body.cases) || body.cases.length !== pricingCases.length) {
      return unavailable(invalid);
    }
    const cases: PricingRecovery["cases"] = [];
    for (const [index, value] of body.cases.entries()) {
      const result = parsePricingCase(value, index);
      if (!result) return unavailable(invalid);
      cases.push(result);
    }
    const passed = cases.filter((item) => item.actual === item.expected).length;
    const status = passed === pricingCases.length ? "PASSED" : "FAILED";
    if (body.passed !== passed || body.status !== status || response.ok !== (status === "PASSED")) {
      return unavailable(invalid);
    }
    return { targetPath, checkedAt: new Date().toISOString(), httpStatus, status, cases, error: null };
  } catch {
    return unavailable("Could not read the pricing check. Retry verification.");
  }
}
