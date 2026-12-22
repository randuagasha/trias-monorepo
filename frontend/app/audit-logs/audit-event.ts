import { Activity, BookOpen, FileClock, Server, ShieldCheck } from "lucide-react";
import type { api } from "@/lib/api-client";

export type AuditEvent = NonNullable<
  Awaited<ReturnType<(typeof api.api)["audit-logs"]["get"]>>["data"]
>["items"][number];

const actions: Record<string, string> = {
  INCIDENT_SIMULATED: "Insiden disimulasikan",
  INCIDENT_REPORTED: "Insiden dilaporkan",
  INCIDENT_ESCALATED: "Insiden dieskalasi",
  INCIDENT_RESOLVED: "Insiden diselesaikan",
  INCIDENT_RECOVERY_VERIFIED: "Pemulihan diperiksa",
  AGENT_INVESTIGATION_COMPLETED: "Investigasi selesai",
  RUNBOOK_ARCHIVED: "Runbook diarsipkan",
  APPROVAL_EXECUTION_FAILED: "Eksekusi persetujuan gagal",
  APPROVAL_EXECUTED: "Persetujuan dieksekusi",
  APPROVAL_REJECTED: "Persetujuan ditolak",
  SERVICE_CREATED: "Layanan ditambahkan",
  SERVICE_UPDATED: "Layanan diperbarui",
  PUBLIC_CLIENT_REPORT_SUBMITTED: "Laporan publik diterima",
};

export function eventLabel(action: string) {
  return Object.hasOwn(actions, action) ? actions[action] : action;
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
  return event.actorName ?? event.actorEmail ?? event.actorId ?? "Aktor tidak tercatat";
}

export function eventSeverity({ metadata }: AuditEvent) {
  const value = metadata?.severity;
  return typeof value === "string" && /^P[0-3]$/.test(value) ? value : undefined;
}
