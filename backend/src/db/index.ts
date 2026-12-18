import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

function resolveSslMode(databaseUrl: string): false | "require" {
  try {
    const parsed = new URL(databaseUrl);
    if (
      parsed.hostname === "localhost" ||
      parsed.hostname === "127.0.0.1" ||
      parsed.hostname === "::1"
    ) {
      return false;
    }
  } catch {
    return "require";
  }

  return "require";
}

function connect(databaseUrl: string) {
  const client = postgres(databaseUrl, {
    max: 1,
    ssl: resolveSslMode(databaseUrl),
    prepare: false,
    connect_timeout: 5,
  });

  return { client, db: drizzle(client, { schema }) };
}

const databaseState = globalThis as typeof globalThis & {
  triaseDatabase?: ReturnType<typeof connect>;
};

export function getDatabase() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error("DATABASE_URL belum diatur.");
  }

  return (databaseState.triaseDatabase ??= connect(databaseUrl));
}
