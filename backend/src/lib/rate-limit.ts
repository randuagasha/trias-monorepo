import { status, type Context } from "elysia";
import { isIP } from "node:net";
import { getDatabase } from "../db";
import { hashSessionToken } from "./crypto";

export function extractClientKey(request: Request) {
  if (process.env.VERCEL !== "1") return "local";
  const ip = request.headers.get("x-vercel-forwarded-for")?.trim();
  return ip && isIP(ip) ? ip : "unknown";
}

async function consumeRequest(scope: string, request: Request) {
  const configured = Number(process.env.RATE_LIMIT_MAX_PER_MIN);
  const limit = Number.isSafeInteger(configured) && configured > 0 ? configured : 15;
  const bucket = hashSessionToken(scope + ":" + extractClientKey(request));
  const { client } = getDatabase();

  return client.begin(async (tx) => {
    // Serialize the sliding window across instances, including the first hit.
    await tx`SELECT pg_advisory_xact_lock(hashtextextended(${bucket}, 0))`;
    const [usage] = await tx<{ hits: number; retry: number }[]>`
      SELECT count(*)::int AS hits,
        ceil(extract(epoch FROM min(hit_at) + interval '1 minute' - statement_timestamp()))::int AS retry
      FROM rate_limit_hits
      WHERE bucket = ${bucket} AND hit_at > statement_timestamp() - interval '1 minute'`;
    if (usage.hits >= limit) {
      return Math.max(1, usage.retry);
    }

    await tx`
      WITH expired AS (
        SELECT id FROM rate_limit_hits
        WHERE hit_at <= statement_timestamp() - interval '1 minute'
        ORDER BY hit_at LIMIT 64 FOR UPDATE SKIP LOCKED
      ), cleaned AS (
        DELETE FROM rate_limit_hits WHERE id IN (SELECT id FROM expired)
      )
      INSERT INTO rate_limit_hits (bucket, hit_at) VALUES (${bucket}, statement_timestamp())`;
    return 0;
  });
}

export async function enforceRateLimit(scope: string, request: Request, set: Context["set"]) {
  try {
    const retry = await consumeRequest(scope, request);
    if (!retry) return null;
    set.headers["Retry-After"] = String(retry);
    return status(429, { error: `Terlalu banyak permintaan. Coba lagi dalam ${retry} detik.` });
  } catch {
    return status(503, { error: "Batas permintaan belum bisa diperiksa. Coba lagi nanti." });
  }
}
