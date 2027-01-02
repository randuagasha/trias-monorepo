import { LEGACY_PROJECT_ID, LEGACY_PROJECT_NAME } from "../lib/project";
import { projects } from "./schema";
import { eq } from "drizzle-orm";
import { demoMode } from "../lib/mode";
import { getDatabase } from "./index";
import { services, users } from "./schema";

if (demoMode) throw new Error("Gunakan db:seed untuk lingkungan demo.");

const leadId = process.argv[2];
const { db, client } = getDatabase();
try {
  await db.transaction(async (tx) => {
    await tx.insert(projects).values({ id: LEGACY_PROJECT_ID, name: LEGACY_PROJECT_NAME }).onConflictDoNothing();
    await tx.insert(services).values([
      { slug: "checkout-api", name: "Checkout API", endpointPath: "/api/checkout", criticality: "P0", description: "Menghitung total dan memproses pesanan." },
      { slug: "notification-service", name: "Notification Service", endpointPath: "/api/notify", criticality: "P2", description: "Mengirim notifikasi pesanan." },
      { slug: "payments-worker", name: "Payments Worker", endpointPath: "/internal/settlements", criticality: "P1", description: "Memproses pembayaran." },
      { slug: "edge-gateway", name: "Edge Gateway", endpointPath: "/", criticality: "P1", description: "Meneruskan permintaan ke layanan toko." },
      { slug: "db-primary", name: "Primary Database", endpointPath: "pg://primary", criticality: "P0", description: "Penyimpanan transaksi toko." },
    ]).onConflictDoNothing({ target: [services.projectId, services.slug] });

    if (leadId) {
      const [user] = await tx.select().from(users).where(eq(users.id, leadId)).limit(1);
      if (!user || user.projectId !== LEGACY_PROJECT_ID || user.email.toLowerCase().endsWith("@triase.demo")) {
        throw new Error("Akun tidak valid.");
      }
      await tx.update(users).set({ role: "TECH_LEAD" }).where(eq(users.id, user.id));
    }
  });
  console.log("Layanan toko siap.", leadId ? "Peran Tech Lead diperbarui." : "");
} finally {
  await client.end();
}
