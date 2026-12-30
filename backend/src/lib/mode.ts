type Environment = Record<string, string | undefined>;

export function isDemo(env: Environment) {
  return env.TRIASE_DEMO_MODE === "true" && env.VERCEL_ENV !== "production";
}

export const demoMode = isDemo(process.env);

function databaseName(value: string) {
  return decodeURIComponent(new URL(value).pathname.slice(1));
}

export function databaseForMode(env: Environment = process.env) {
  if (!isDemo(env)) return env.DATABASE_URL;
  const url = env.DEMO_DATABASE_URL?.trim();
  if (!url) throw new Error("Mode demo memerlukan DEMO_DATABASE_URL.");

  const name = databaseName(url);
  if (
    !/^[a-zA-Z0-9_]+_demo$/.test(name) ||
    (env.DATABASE_URL && databaseName(env.DATABASE_URL) === name)
  ) {
    throw new Error("Gunakan database demo terpisah dengan akhiran _demo.");
  }
  return url;
}
