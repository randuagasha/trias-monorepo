import { LEGACY_PROJECT_ID, LEGACY_PROJECT_NAME } from "../lib/project";
import { projects, invitations } from "./schema";
import { databaseForMode, demoMode } from "../lib/mode";
import { notInArray, sql } from "drizzle-orm";
import { hashPassword } from "../lib/crypto";
import { getDatabase } from "./index";
import {
  agentSteps,
  approvalRequests,
  auditLogs,
  healthChecks,
  incidents,
  runbooks,
  services,
  statusUpdates,
  users,
} from "./schema";

export const DEMO_ACCOUNTS = {
  TECH_LEAD: {
    id: "10000000-0000-4000-8000-000000000001",
    email: "lead@triase.demo",
    name: "Raka Pratama",
    role: "TECH_LEAD" as const,
    password: "TriaseLead2026!",
  },
  DEVELOPER: {
    id: "10000000-0000-4000-8000-000000000002",
    email: "dev@triase.demo",
    name: "Nadia Kusuma",
    role: "DEVELOPER" as const,
    password: "TriaseDev2026!",
  },
};

const HEALTH_CHECK_ID = "00000000-0000-4000-8000-000000000001";

const SERVICE_IDS = {
  edgeGateway: "20000000-0000-4000-8000-000000000001",
  checkoutApi: "20000000-0000-4000-8000-000000000002",
  paymentsWorker: "20000000-0000-4000-8000-000000000003",
  dbPrimary: "20000000-0000-4000-8000-000000000004",
  notificationService: "20000000-0000-4000-8000-000000000005",
} as const;

const INCIDENT_IDS = {
  poolExhaustion: "30000000-0000-4000-8000-000000000001",
  notificationRetry: "30000000-0000-4000-8000-000000000002",
} as const;

const RUNBOOK_IDS = {
  poolExhaustion: "40000000-0000-4000-8000-000000000001",
  notificationRetry: "40000000-0000-4000-8000-000000000002",
} as const;

const STATUS_UPDATE_ID = "50000000-0000-4000-8000-000000000001";

const AUDIT_LOG_IDS = {
  poolResolved: "60000000-0000-4000-8000-000000000001",
  runbookPublished: "60000000-0000-4000-8000-000000000002",
} as const;

export interface ResetDemoSummary {
  users: number;
  services: number;
  incidents: number;
  runbooks: number;
  statusUpdates: number;
  auditLogs: number;
}

export async function resetAndSeedDemoData(): Promise<ResetDemoSummary> {
  if (!demoMode) throw new Error("Reset hanya tersedia di mode demo.");
  const { db } = getDatabase();
  const now = new Date();
  const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const threeDaysAgo = new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000);

  const poolMitigatedAt = new Date(sevenDaysAgo.getTime() + 10 * 60_000);
  const poolResolvedAt = new Date(sevenDaysAgo.getTime() + 25 * 60_000);
  const retryMitigatedAt = new Date(threeDaysAgo.getTime() + 30 * 60_000);
  const retryResolvedAt = new Date(threeDaysAgo.getTime() + 60 * 60_000);

  const leadPasswordHash = hashPassword(DEMO_ACCOUNTS.TECH_LEAD.password);
  const devPasswordHash = hashPassword(DEMO_ACCOUNTS.DEVELOPER.password);

  await db.transaction(async (tx) => {
    const [target] = await tx.execute(sql`select current_database() as name`);
    const name = String(target?.name);
    if (!name.endsWith("_demo") || new URL(databaseForMode() ?? "").pathname !== "/" + name) {
      throw new Error("Database demo tidak valid.");
    }

    await tx.insert(projects).values({ id: LEGACY_PROJECT_ID, name: LEGACY_PROJECT_NAME }).onConflictDoNothing();
    await tx
      .insert(healthChecks)
      .values({ id: HEALTH_CHECK_ID })
      .onConflictDoNothing({ target: healthChecks.id });

    // Bersihkan data operasional dari anak ke induk sebelum mengisi ulang data sintetis.
    await tx.delete(invitations);
    await tx.delete(auditLogs);
    await tx.delete(runbooks);
    await tx.delete(statusUpdates);
    await tx.delete(approvalRequests);
    await tx.delete(agentSteps);
    await tx.delete(incidents);
    await tx.delete(services);

    await tx
      .delete(users)
      .where(notInArray(users.id, [DEMO_ACCOUNTS.TECH_LEAD.id, DEMO_ACCOUNTS.DEVELOPER.id]));

    await tx.delete(projects).where(notInArray(projects.id, [LEGACY_PROJECT_ID]));
    await tx.update(projects).set({ webhookHash: null });
    // Pertahankan ID akun demo tetap stabil agar sesi Tech Lead aktif tidak ikut terhapus saat reset.
    const demoUsers = [
      { ...DEMO_ACCOUNTS.TECH_LEAD, passwordHash: leadPasswordHash },
      { ...DEMO_ACCOUNTS.DEVELOPER, passwordHash: devPasswordHash },
    ];

    for (const account of demoUsers) {
      await tx
        .insert(users)
        .values({
          id: account.id,
          email: account.email,
          name: account.name,
          role: account.role,
          passwordHash: account.passwordHash,
        })
        .onConflictDoUpdate({
          target: users.id,
          set: {
            email: account.email,
            name: account.name,
            role: account.role,
            passwordHash: account.passwordHash,
          },
        });
    }

    await tx.insert(services).values([
      {
        id: SERVICE_IDS.edgeGateway,
        slug: "edge-gateway",
        name: "Edge Gateway",
        endpointPath: "/",
        criticality: "P1",
        healthStatus: "OPERATIONAL",
        description: "Gerbang ingress publik untuk routing trafik dan terminasi TLS seluruh layanan.",
        updatedAt: now,
      },
      {
        id: SERVICE_IDS.checkoutApi,
        slug: "checkout-api",
        name: "Checkout API",
        endpointPath: "/api/checkout",
        criticality: "P0",
        healthStatus: "OPERATIONAL",
        description: "Layanan inti pemrosesan keranjang belanja, validasi stok, dan pembuatan order.",
        updatedAt: now,
      },
      {
        id: SERVICE_IDS.paymentsWorker,
        slug: "payments-worker",
        name: "Payments Worker",
        endpointPath: "/workers/payments",
        criticality: "P1",
        healthStatus: "OPERATIONAL",
        description: "Worker asinkron untuk settlement pembayaran, rekonsiliasi, dan callback gateway.",
        updatedAt: now,
      },
      {
        id: SERVICE_IDS.dbPrimary,
        slug: "db-primary",
        name: "Primary Database",
        endpointPath: "pg://primary",
        criticality: "P0",
        healthStatus: "OPERATIONAL",
        description: "Cluster PostgreSQL utama yang menyimpan transaksi checkout dan status pembayaran.",
        updatedAt: now,
      },
      {
        id: SERVICE_IDS.notificationService,
        slug: "notification-service",
        name: "Notification Service",
        endpointPath: "/api/notify",
        criticality: "P2",
        healthStatus: "OPERATIONAL",
        description: "Layanan pengiriman notifikasi email transaksi dan peringatan operasional ke klien.",
        updatedAt: now,
      },
    ]);

    await tx.insert(incidents).values([
      {
        id: INCIDENT_IDS.poolExhaustion,
        code: "TR-0792-DBP",
        source: "WEBHOOK",
        title: "Lonjakan HTTP 503 di checkout-api akibat connection pool exhaustion",
        description:
          "Setelah menaikkan worker concurrency pada payments-worker, koneksi ke db-primary mencapai batas maksimum sehingga request checkout-api mengalami timeout.",
        serviceId: SERVICE_IDS.checkoutApi,
        status: "RESOLVED",
        severity: "P0",
        stackTrace:
          "PostgresError: sorry, too many clients already\n    at Pool.acquire (src/db/pool.ts:48:15)\n    at createCheckoutOrder (src/modules/checkout/service.ts:112:22)",
        commitSha: "9f4c2a1",
        rootCause:
          "Kenaikan PAYMENT_WORKER_CONCURRENCY dari 8 ke 48 tanpa menyesuaikan batas koneksi pool menghabiskan seluruh slot koneksi db-primary.",
        confidence: 96,
        immediateMitigation:
          "Kembalikan concurrency payments-worker ke 8 sementara dan pantau slot koneksi db-primary hingga checkout-api stabil.",
        proposedPatch:
          "Turunkan PAYMENT_WORKER_CONCURRENCY ke 12 dan batasi max pool per instance worker menjadi 10 koneksi.",
        affectedRequests: 1420,
        mitigatedAt: poolMitigatedAt,
        resolvedAt: poolResolvedAt,
        postmortem: {
          generatedAt: poolResolvedAt.toISOString(),
          incidentCode: "TR-0792-DBP",
          severity: "P0",
          slaOutcome: "MET",
          summary: "Skenario historis sintetis: checkout-api pulih setelah kapasitas worker disesuaikan.",
          rootCause: "Concurrency worker yang meningkat menghabiskan slot koneksi database.",
          impact: "1.420 permintaan checkout terdampak dalam skenario demo.",
          mitigationAndFix: "Turunkan concurrency sementara, lalu sesuaikan batas koneksi per worker.",
          recoveryEvidence: "Data seed historis sintetis; tidak ada hasil probe live yang tersimpan.",
          preventionNotes: "Pantau saturasi pool dan uji beban sebelum menaikkan concurrency.",
        },
        createdAt: sevenDaysAgo,
        updatedAt: poolResolvedAt,
      },
      {
        id: INCIDENT_IDS.notificationRetry,
        code: "TR-0803-NTF",
        source: "CLIENT_REPORT",
        title: "Keterlambatan pengiriman email struk pada notification-service",
        description:
          "Klien melaporkan email konfirmasi transaksi terlambat lebih dari 15 menit saat trafik promosi meningkat.",
        serviceId: SERVICE_IDS.notificationService,
        status: "RESOLVED",
        severity: "P2",
        stackTrace:
          "TimeoutError: Relay connection timed out after 5000ms\n    at sendTransactionalMail (src/integrations/mailer.ts:64:11)",
        commitSha: "3b8e7d0",
        rootCause:
          "Antrean retry tanpa exponential backoff memicu retry storm saat relay SMTP mengalami peningkatan latensi sementara.",
        confidence: 92,
        immediateMitigation:
          "Jeda pemrosesan ulang email gagal sementara dan pertahankan antrean agar pengiriman dapat dilanjutkan saat latensi relay SMTP normal.",
        proposedPatch:
          "Aktifkan exponential backoff dengan jitter dan batas maksimum 3 percobaan pada queue notification-service.",
        affectedRequests: 318,
        mitigatedAt: retryMitigatedAt,
        resolvedAt: retryResolvedAt,
        postmortem: {
          generatedAt: retryResolvedAt.toISOString(),
          incidentCode: "TR-0803-NTF",
          severity: "P2",
          slaOutcome: "MET",
          summary: "Skenario historis sintetis: pengiriman notifikasi kembali stabil setelah antrean retry dikendalikan.",
          rootCause: "Retry tanpa backoff meningkatkan beban relay SMTP.",
          impact: "318 permintaan notifikasi terdampak dalam skenario demo.",
          mitigationAndFix: "Jeda retry sementara, lalu gunakan exponential backoff dengan batas percobaan.",
          recoveryEvidence: "Data seed historis sintetis; tidak ada hasil probe live yang tersimpan.",
          preventionNotes: "Pantau kedalaman antrean dan latensi relay; tambahkan uji retry.",
        },
        createdAt: threeDaysAgo,
        updatedAt: retryResolvedAt,
      },
    ]);

    await tx.insert(runbooks).values([
      {
        id: RUNBOOK_IDS.poolExhaustion,
        title: "Mitigasi Connection Pool Exhaustion Pasca Kenaikan Concurrency Worker",
        serviceId: SERVICE_IDS.dbPrimary,
        symptomPattern:
          "HTTP 503 pada /api/checkout, PostgresError: too many clients already, atau acquire timeout di db-primary sesaat setelah deploy payments-worker.",
        rootCauseSummary:
          "Kenaikan concurrency pada payments-worker membuat total koneksi aktif melampaui batas max_connections di db-primary sehingga layanan P0 seperti checkout-api kehabisan koneksi.",
        resolutionSteps:
          "1. Audit perubahan env/konfigurasi concurrency pada payments-worker.\n2. Rollback atau turunkan concurrency worker dan atur max pool per worker <= 10.\n3. Pantau metrik active connections di db-primary hingga kembali di bawah 70%.\n4. Verifikasi error rate /api/checkout kembali ke 0% sebelum menutup insiden.",
        sourceIncidentId: INCIDENT_IDS.poolExhaustion,
        createdAt: poolResolvedAt,
      },
      {
        id: RUNBOOK_IDS.notificationRetry,
        title: "Penanganan Retry Storm & Timeout Relay di Notification Service",
        serviceId: SERVICE_IDS.notificationService,
        symptomPattern:
          "Keterlambatan email transaksi > 5 menit, lonjakan kedalaman antrean /api/notify, dan TimeoutError pada pengiriman relay.",
        rootCauseSummary:
          "Retry segera tanpa backoff menyebabkan penumpukan worker dan memperburuk saturasi koneksi ke penyedia email eksternal.",
        resolutionSteps:
          "1. Aktifkan rate-limit sementara pada consumer antrean notifikasi.\n2. Terapkan exponential backoff dengan jitter dan dead-letter queue untuk percobaan > 3x.\n3. Drain backlog bertahap sambil memantau latensi p95 pengiriman.",
        sourceIncidentId: INCIDENT_IDS.notificationRetry,
        createdAt: retryResolvedAt,
      },
    ]);

    await tx.insert(statusUpdates).values({
      id: STATUS_UPDATE_ID,
      incidentId: null,
      serviceId: null,
      title: "Seluruh Layanan Beroperasi Normal",
      message:
        "Seluruh layanan inti TRIAS (Edge Gateway, Checkout API, Payments Worker, Primary Database, dan Notification Service) terpantau stabil tanpa gangguan aktif.",
      state: "RESOLVED",
      isPublic: true,
      publishedAt: now,
    });

    await tx.insert(auditLogs).values([
      {
        id: AUDIT_LOG_IDS.poolResolved,
        actorId: DEMO_ACCOUNTS.TECH_LEAD.id,
        actorRole: DEMO_ACCOUNTS.TECH_LEAD.role,
        incidentId: INCIDENT_IDS.poolExhaustion,
        action: "INCIDENT_RESOLVED",
        metadata: {
          incidentCode: "TR-0792-DBP",
          summary: "Rollback concurrency payments-worker dan verifikasi stabilitas db-primary.",
        },
        createdAt: poolResolvedAt,
      },
      {
        id: AUDIT_LOG_IDS.runbookPublished,
        actorId: DEMO_ACCOUNTS.DEVELOPER.id,
        actorRole: DEMO_ACCOUNTS.DEVELOPER.role,
        incidentId: INCIDENT_IDS.notificationRetry,
        action: "RUNBOOK_ARCHIVED",
        metadata: {
          incidentCode: "TR-0803-NTF",
          runbookId: RUNBOOK_IDS.notificationRetry,
        },
        createdAt: retryResolvedAt,
      },
    ]);
  });

  return {
    users: 2,
    services: 5,
    incidents: 2,
    runbooks: 2,
    statusUpdates: 1,
    auditLogs: 2,
  };
}
