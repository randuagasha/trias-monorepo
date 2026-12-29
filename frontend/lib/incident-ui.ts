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

export const SLA_STATE_LABEL: Record<SlaState, string> = {
  ON_TRACK: "SLA ON TRACK",
  AT_RISK: "SLA AT RISK",
  BREACHED: "SLA BREACHED",
  MET: "SLA MET",
};

export const ESCALATION_SOURCE_LABEL: Record<EscalationSource, string> = {
  AI_LOW_CONFIDENCE: "AI LOW CONFIDENCE",
  TOOL_FAILURE: "TOOL FAILURE",
  SLA_BREACH: "SLA BREACH",
  MANUAL_ESCALATION: "MANUAL ESCALATION",
};

export function formatRemainingDuration(remainingSeconds: number): string {
  const isOverdue = remainingSeconds < 0;
  const total = Math.abs(Math.floor(remainingSeconds));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;

  const pad = (n: number) => String(n).padStart(2, "0");
  const formatted =
    hours > 0
      ? `${hours}h ${pad(minutes)}m ${pad(seconds)}s`
      : `${pad(minutes)}m ${pad(seconds)}s`;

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
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}
