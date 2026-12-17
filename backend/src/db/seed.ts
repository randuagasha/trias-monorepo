import { getDatabase } from "./index";
import { healthChecks } from "./schema";

const { client, db } = getDatabase();

try {
  await db
    .insert(healthChecks)
    .values({ id: "00000000-0000-4000-8000-000000000001" })
    .onConflictDoNothing({ target: healthChecks.id });
} finally {
  await client.end();
}
