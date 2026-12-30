import { databaseForMode } from "./src/lib/mode";
import { config } from "dotenv";
import { defineConfig } from "drizzle-kit";

config({ path: [".env.local", ".env"], quiet: true });

const databaseUrl = databaseForMode();

export default defineConfig({
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  ...(databaseUrl && { dbCredentials: { url: databaseUrl } }),
});
