import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

function connect(databaseUrl: string) {
  const client = postgres(databaseUrl, {
    max: 1,
    ssl: "require",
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
