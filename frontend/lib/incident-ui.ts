import type { ApprovalStatus, AgentStepStatus } from "@/components/incidents/types";

export type IncidentStatus =
  | "OPEN"
  | "INVESTIGATING"
  | "WAITING_APPROVAL"
  | "EXECUTING"
  | "MITIGATED"
  | "RESOLVED"
  | "REJECTED";

export type IncidentSeverity = "P0" | "P1" | "P2" | "P3";

export type SlaState = "ON_TRACK" | "AT_RISK" | "BREACHED" | "MET";

export type EscalationSource =
  | "AI_LOW_CONFIDENCE"
  | "TOOL_FAILURE"
  | "SLA_BREACH"
  | "MANUAL_ESCALATION";

export const SEVERITY_BADGE_CLASS: Record<IncidentSeverity, string> = {
  P0: "bg-[var(--color-dusty-rose)] text-[var(--color-error-text)]",
  P1: "bg-[var(--color-amber)] text-[var(--color-warning-text)]",
  P2: "bg-[var(--color-soft-gray)] text-[var(--color-charcoal)]",
  P3: "bg-[var(--color-paper)] text-[var(--color-charcoal)]",
};

export const STATUS_BADGE_CLASS: Record<IncidentStatus, string> = {
  OPEN: "bg-[var(--color-dusty-rose)] text-[var(--color-error-text)]",
  INVESTIGATING: "bg-[var(--color-powder-blue)] text-[var(--color-info-text)]",
  WAITING_APPROVAL: "bg-[var(--color-amber)] text-[var(--color-warning-text)]",
  EXECUTING: "bg-[var(--color-powder-blue)] text-[var(--color-info-text)]",
  MITIGATED: "bg-[var(--color-sage)] text-[var(--color-charcoal)]",
  RESOLVED: "bg-[var(--color-sage)] text-[var(--color-charcoal)]",
  REJECTED: "bg-[var(--color-soft-gray)] text-[var(--color-charcoal)]",
};

export const SLA_BADGE_CLASS: Record<SlaState, string> = {
  ON_TRACK: "bg-[var(--color-sage)] text-[var(--color-charcoal)]",
  AT_RISK: "bg-[var(--color-amber)] text-[var(--color-warning-text)]",
  BREACHED: "bg-[var(--color-dusty-rose)] text-[var(--color-error-text)]",
  MET: "bg-[var(--color-soft-gray)] text-[var(--color-charcoal)]",
};

export const INCIDENT_STATUS_LABEL: Record<IncidentStatus, string> = {
  OPEN: "Baru",
  INVESTIGATING: "Sedang diselidiki",
  WAITING_APPROVAL: "Menunggu persetujuan",
  EXECUTING: "Menjalankan tindakan",
  MITIGATED: "Dampak terkendali",
  RESOLVED: "Selesai",
  REJECTED: "Ditolak",
};

export const APPROVAL_STATUS_LABEL: Record<ApprovalStatus, string> = {
  PENDING: "Menunggu",
  APPROVED: "Disetujui",
  EXECUTING: "Sedang dijalankan",
  EXECUTED: "Sudah dijalankan",
  REJECTED: "Ditolak",
};

export const CI_LABEL: Record<string, string> = {
  completed: "Selesai",
  waiting: "Menunggu alur kerja",
  queued: "Dalam antrean",
  pending: "Menunggu",
  requested: "Permintaan diterima",
  in_progress: "Sedang berjalan",
  success: "Lulus",
  failure: "Gagal",
  timed_out: "Waktu habis",
  cancelled: "Dibatalkan",
  skipped: "Dilewati",
  closed: "PR ditutup",
  action_required: "Perlu tindakan",
};

export const TOOL_LABEL: Record<string, string> = {
  parse_stack_trace: "Baca stack trace",
  query_service_registry: "Periksa layanan terdampak",
  search_runbooks: "Cari runbook terkait",
  fetch_github_diff: "Periksa perubahan di GitHub",
  synthesize_and_draft: "Rangkum temuan dan usulkan perbaikan",
  external_coding_agent: "Analisis oleh agen eksternal",
};

export const STEP_LABEL: Record<AgentStepStatus, string> = {
  RUNNING: "Berjalan",
  COMPLETE: "Selesai",
  FAILED: "Gagal",
  REVIEW: "Usulan siap",
};

export const SOURCE_LABEL = {
  WEBHOOK: "Webhook",
  CLIENT_REPORT: "Laporan pelanggan",
  SIMULATION: "Simulasi",
};

export function escalationMessage(reason: string, historical = false) {
  const match = reason.match(/^Eskalasi otomatis: tingkat keyakinan diagnosis AI \((\d+)%\) berada di bawah ambang batas aman \((\d+)%\)\./i);
  if (!match) return reason;
  const summary = `Keyakinan AI ${match[1]}%, di bawah batas ${match[2]}%.`;
  return historical ? summary : summary + " Tech Lead perlu meninjau diagnosis ini.";
}

export function isEscalationActive(status: IncidentStatus) {
  return status === "OPEN" || status === "INVESTIGATING" || status === "WAITING_APPROVAL";
}

export const UPDATE_LABEL = {
  INVESTIGATING: "Sedang diselidiki",
  IDENTIFIED: "Penyebab ditemukan",
  MONITORING: "Dalam pemantauan",
  RESOLVED: "Selesai",
};

export const FAILED_ACTION_LABEL: Record<string, string> = {
  create_github_issue: "Buat GitHub Issue",
  publish_status_update: "Perbarui status publik",
  send_client_email: "Kirim email pelanggan",
  create_draft_pr: "Buat Draft PR",
};

export const SLA_STATE_LABEL: Record<SlaState, string> = {
  ON_TRACK: "SLA aman",
  AT_RISK: "SLA hampir habis",
  BREACHED: "SLA terlewat",
  MET: "SLA terpenuhi",
};

export const ESCALATION_SOURCE_LABEL: Record<EscalationSource, string> = {
  AI_LOW_CONFIDENCE: "Keyakinan AI rendah",
  TOOL_FAILURE: "Pemeriksaan gagal",
  SLA_BREACH: "SLA terlewat",
  MANUAL_ESCALATION: "Eskalasi manual",
};

export function formatRemainingDuration(remainingSeconds: number): string {
  const isOverdue = remainingSeconds < 0;
  const total = Math.abs(Math.floor(remainingSeconds));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;

  const pad = (n: number) => String(n).padStart(2, "0");
  const formatted = [hours, minutes, seconds].map(pad).join(":");

  return isOverdue ? `-${formatted}` : formatted;
}

export function formatTimestamp(value: string | Date | null | undefined): string {
  if (!value) {
    return "—";
  }
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "—";
  }
  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}
