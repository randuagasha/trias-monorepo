import type { IncidentRecoveryCheck } from "../types/incident";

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
