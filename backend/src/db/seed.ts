import { getDatabase } from "./index";
import { resetAndSeedDemoData } from "./reset-demo";

const { client } = getDatabase();

try {
  await resetAndSeedDemoData();
} finally {
  await client.end();
}
