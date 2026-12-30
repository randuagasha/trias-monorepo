import { databaseForMode } from "../lib/mode";
import { X509Certificate } from "node:crypto";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

type DatabaseSslMode = false | "require" | { ca: string; rejectUnauthorized: true };

function parseDatabaseCaCert(value: string): string {
  const trimmed = value.trim();
  const pem = (trimmed.startsWith("-----BEGIN")
    ? trimmed
    : Buffer.from(trimmed, "base64").toString("utf8"))
    .replace(/\\r\\n|\\n/g, "\n")
    .trim();

  const certificates = pem.match(/-----BEGIN CERTIFICATE-----[\s\S]*?-----END CERTIFICATE-----/g);
  if (!certificates || pem.replace(/-----BEGIN CERTIFICATE-----[\s\S]*?-----END CERTIFICATE-----/g, "").trim()) {
    throw new Error("DATABASE_CA_CERT harus berupa sertifikat PEM atau base64 PEM yang valid.");
  }

  try {
    for (const certificate of certificates) new X509Certificate(certificate);
  } catch {
    throw new Error("DATABASE_CA_CERT memuat sertifikat yang tidak valid.");
  }

  return certificates.join("\n");
}

export function resolveSslMode(
  databaseUrl: string,
  caCert = process.env.DATABASE_CA_CERT,
): DatabaseSslMode {
  try {
    const parsed = new URL(databaseUrl);
    if (["localhost", "127.0.0.1", "::1", "[::1]"].includes(parsed.hostname)) {
      return false;
    }
  } catch {
    // Let the driver validate the URL; do not opt out of TLS.
  }

  if (!caCert?.trim()) return "require";

  return { ca: parseDatabaseCaCert(caCert), rejectUnauthorized: true };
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
  const databaseUrl = databaseForMode();
  if (!databaseUrl) {
    throw new Error("DATABASE_URL belum diatur.");
  }

  return (databaseState.triaseDatabase ??= connect(databaseUrl));
}
