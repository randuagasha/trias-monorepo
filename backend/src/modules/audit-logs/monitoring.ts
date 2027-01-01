import { and, asc, count, desc, eq, gt, lt, notExists, sql } from "drizzle-orm";
import { getDatabase } from "../../db";
import { agentSteps, auditLogs, incidents } from "../../db/schema";
import { createAuditLog } from "./service";

const reasons = {
  webhook: {
    key: "Periksa kunci webhook dan project yang dipilih.",
    format: "Periksa format JSON dan kolom wajib pada laporan.",
    slug: "Samakan serviceSlug dengan slug di halaman Layanan.",
    conflict: "Gunakan eventId baru jika isi laporan berubah.",
    limit: "Kurangi frekuensi laporan dan ikuti Retry-After.",
    server: "Laporan gagal diproses. Periksa koneksi database.",
  },
  email: {
    configuration: "Periksa alamat aplikasi dan pengaturan SMTP.",
    recovery: "Link pemulihan gagal dikirim. Periksa SMTP dan alamat pengirim.",
    password: "Notifikasi perubahan kata sandi gagal dikirim. Periksa SMTP.",
    escalation: "Email eskalasi gagal dikirim. Periksa SMTP dan tujuan eskalasi.",
    client: "Email klien gagal dikirim. Periksa hasil persetujuan sebelum mencoba lagi.",
  },
  ai: {
    configuration: "Periksa konfigurasi penyedia dan model AI.",
    quota: "Kuota investigasi project habis. Tunggu hingga kuota tersedia.",
    timeout: "Penyedia AI tidak merespons tepat waktu. Coba lagi atau pilih model lain.",
    provider: "Permintaan ditolak penyedia AI. Periksa akses model dan kuota.",
    connection: "Koneksi ke penyedia AI gagal. Periksa alamat dan ketersediaan server.",
    output: "Hasil AI tidak sesuai format. Coba lagi atau pilih model lain.",
    draft: "Pembuatan Draft PR gagal. Periksa hasil investigasi sebelum meninjau tindakan.",
    persistence: "Hasil investigasi gagal disimpan. Periksa database.",
    unexpected: "Investigasi terhenti. Periksa status insiden dan log server.",
  },
};

type Channel = keyof typeof reasons;
type Failure = {
  [K in Channel]: { channel: K; reason: keyof typeof reasons[K] }
}[Channel] & { projectId?: string; incidentId?: string; httpStatus?: number };

export function failureMessage(channel: Channel, reason: string, status?: number) {
  const labels: Record<string, string> = reasons[channel];
  const message = Object.hasOwn(labels, reason) ? labels[reason] : "Periksa log server.";
  return status ? `${message} (HTTP ${status})` : message;
}

// Never forward request bodies, provider responses, recipients, or exception objects.
export async function recordFailure({ projectId, incidentId, channel, reason, httpStatus }: Failure) {
  const metadata = { channel, reason, httpStatus: httpStatus ?? null };
  console.warn(JSON.stringify({ event: "integration_failure", projectId, incidentId, ...metadata }));
  if (!projectId) return;
  try {
    await createAuditLog({
      projectId, incidentId, actorRole: "SYSTEM", actorId: null,
      action: "INTEGRATION_FAILED", metadata,
    });
  } catch {
    // Monitoring must not turn a failed optional action into a failed investigation.
    console.error(JSON.stringify({ event: "monitor_write_failed", projectId, channel }));
  }
}

export async function integrationSummary(projectId: string) {
  const { db } = getDatabase();
  const scope = and(eq(auditLogs.projectId, projectId), eq(auditLogs.action, "INTEGRATION_FAILED"),
    gt(auditLogs.createdAt, sql`now() - interval '24 hours'`));
  const channel = sql<Channel>`${auditLogs.metadata}->>'channel'`;
  const [totals, recent, pending] = await Promise.all([
    db.select({ channel, total: count() }).from(auditLogs).where(scope).groupBy(channel),
    db.select({ channel, at: auditLogs.createdAt, metadata: auditLogs.metadata,
      incidentId: incidents.id, code: incidents.code })
      .from(auditLogs).leftJoin(incidents, and(eq(incidents.id, auditLogs.incidentId),
        eq(incidents.projectId, projectId)))
      .where(scope).orderBy(desc(auditLogs.createdAt)).limit(8),
    db.select({ id: incidents.id, code: incidents.code, since: incidents.updatedAt })
      .from(incidents).where(and(eq(incidents.projectId, projectId), eq(incidents.status, "INVESTIGATING"),
        lt(incidents.updatedAt, sql`now() - interval '10 minutes'`),
        notExists(db.select({ id: agentSteps.id }).from(agentSteps).where(and(
          eq(agentSteps.incidentId, incidents.id), eq(agentSteps.toolName, "external_coding_agent"),
          eq(agentSteps.status, "RUNNING"),
        ))))).orderBy(asc(incidents.updatedAt)).limit(11),
  ]);
  const counts = { webhook: 0, email: 0, ai: 0 };
  for (const row of totals) if (Object.hasOwn(counts, row.channel)) counts[row.channel] = row.total;
  return {
    counts,
    recent: recent.filter(row => Object.hasOwn(counts, row.channel)).map(({ metadata, ...row }) => ({
      ...row,
      message: failureMessage(row.channel, String(metadata?.reason),
        typeof metadata?.httpStatus === "number" ? metadata.httpStatus : undefined),
    })),
    pending: pending.slice(0, 10),
    hasMorePending: pending.length > 10,
  };
}
