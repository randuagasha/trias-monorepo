const WINDOW_MS = 60_000;
const DEFAULT_MAX_PER_MIN = 15;
const MAX_TRACKED_KEYS = 2_000;

const requestTimestamps = new Map<string, number[]>();

export type RateLimitResult =
  | {
      allowed: true;
      limit: number;
      remaining: number;
    }
  | {
      allowed: false;
      limit: number;
      retryAfterSeconds: number;
      error: string;
    };

function getRateLimitMax(): number {
  const parsed = Number.parseInt(process.env.RATE_LIMIT_MAX_PER_MIN ?? "", 10);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return DEFAULT_MAX_PER_MIN;
  }
  return parsed;
}

export function extractClientKey(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const firstIp = forwarded.split(",")[0]?.trim();
    if (firstIp) {
      return firstIp;
    }
  }

  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) {
    return realIp;
  }

  return "local";
}

function pruneStaleKeys(now: number): void {
  if (requestTimestamps.size <= MAX_TRACKED_KEYS) {
    return;
  }

  for (const [key, timestamps] of requestTimestamps.entries()) {
    const active = timestamps.filter((ts) => now - ts < WINDOW_MS);
    if (active.length === 0) {
      requestTimestamps.delete(key);
    } else {
      requestTimestamps.set(key, active);
    }
  }
}

export function checkRateLimit(scope: string, request: Request): RateLimitResult {
  const now = Date.now();
  const limit = getRateLimitMax();
  const bucketKey = `${scope}:${extractClientKey(request)}`;

  pruneStaleKeys(now);

  const existing = requestTimestamps.get(bucketKey) ?? [];
  const active = existing.filter((ts) => now - ts < WINDOW_MS);

  if (active.length >= limit) {
    const oldestActive = active[0] ?? now;
    const retryAfterMs = Math.max(1_000, WINDOW_MS - (now - oldestActive));
    const retryAfterSeconds = Math.ceil(retryAfterMs / 1_000);
    requestTimestamps.set(bucketKey, active);

    return {
      allowed: false,
      limit,
      retryAfterSeconds,
      error: `Terlalu banyak permintaan. Coba lagi dalam ${retryAfterSeconds} detik.`,
    };
  }

  active.push(now);
  requestTimestamps.set(bucketKey, active);

  return {
    allowed: true,
    limit,
    remaining: Math.max(0, limit - active.length),
  };
}
