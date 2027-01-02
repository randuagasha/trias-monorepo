import { Activity, BookOpen, FileClock, Server, ShieldCheck } from "lucide-react";
import type { api } from "@/lib/api-client";

export type AuditEvent = NonNullable<
  Awaited<ReturnType<(typeof api.api)["audit-logs"]["get"]>>["data"]
>["items"][number];

const actions: Record<string, string> = {
  EXTERNAL_TASK_READY: "Tugas agen eksternal siap",
  EXTERNAL_TASK_CANCELLED: "Tugas agen eksternal dibatalkan",
  EXTERNAL_RESULT_IMPORTED: "Hasil agen eksternal diimpor",
  INCIDENT_SIMULATED: "Insiden disimulasikan",
  AI_INVESTIGATION_STARTED: "Investigasi AI dimulai",
  PASSWORD_RESET: "Kata sandi dipulihkan",
  PASSWORD_CHANGED: "Kata sandi diubah",
  WEBHOOK_EXTERNAL_TESTED: "Uji webhook dari luar dashboard diterima",
  WEBHOOK_TESTED: "Uji webhook dari dashboard berhasil",
  WEBHOOK_KEY_ISSUED: "Kunci webhook dibuat",
  WEBHOOK_KEY_REVOKED: "Kunci webhook dicabut",
  INCIDENT_REPORTED: "Insiden dilaporkan",
  INCIDENT_ESCALATED: "Insiden diteruskan ke Tech Lead",
  INCIDENT_RESOLVED: "Insiden selesai",
  INCIDENT_RECOVERY_VERIFIED: "Pemulihan diperiksa",
  AGENT_ESCALATED_TOOL_FAILURE: "Eskalasi otomatis karena pemeriksaan gagal",
  AGENT_ESCALATED_LOW_CONFIDENCE: "Eskalasi otomatis karena AI belum yakin",
  AGENT_ESCALATED_SLA_BREACH: "Eskalasi otomatis karena SLA terlewat",
  AGENT_INVESTIGATION_COMPLETED: "Investigasi selesai",
  RUNBOOK_ARCHIVED: "Runbook disimpan",
  APPROVAL_EXECUTION_FAILED: "Tindakan yang disetujui gagal dijalankan",
  APPROVAL_EXECUTED: "Tindakan yang disetujui sudah dijalankan",
  APPROVAL_REJECTED: "Persetujuan ditolak",
  SERVICE_CREATED: "Layanan ditambahkan",
  SERVICE_ARCHIVED: "Layanan diarsipkan",
  SERVICE_RESTORED: "Layanan dipulihkan",
  SERVICE_UPDATED: "Layanan diperbarui",
  PUBLIC_CLIENT_REPORT_SUBMITTED: "Laporan publik diterima",
};

export function eventLabel(action: string) {
  return Object.hasOwn(actions, action) ? actions[action] : "Aktivitas lainnya";
}

export function eventIcon(action: string) {
  if (action.startsWith("INCIDENT_") || action.startsWith("AGENT_"))
    return { icon: Activity, tone: "incident" };
  if (action === "RUNBOOK_ARCHIVED") return { icon: BookOpen, tone: "runbook" };
  if (action.startsWith("APPROVAL_")) return { icon: ShieldCheck, tone: "approval" };
  if (action.startsWith("SERVICE_")) return { icon: Server, tone: "service" };
  return { icon: FileClock, tone: "event" };
}

export function actorLabel(event: AuditEvent) {
  if (event.actorRole === "WEBHOOK") return "Webhook";
  return event.actorName ?? event.actorEmail ?? event.actorId ?? "Pengguna tidak diketahui";
}

export function eventSeverity({ metadata }: AuditEvent) {
  const value = metadata?.severity;
  return typeof value === "string" && /^P[0-3]$/.test(value) ? value : undefined;
}
