import { Filter, RefreshCw } from "lucide-react";
import type { IncidentSeverity,IncidentStatus } from "@/lib/incident-ui";

const STATUS_OPTIONS: Array<{ value: "" | IncidentStatus; label: string }> = [
  { value: "", label: "All statuses" },
  { value: "OPEN", label: "OPEN" },
  { value: "INVESTIGATING", label: "INVESTIGATING" },
  { value: "WAITING_APPROVAL", label: "WAITING_APPROVAL" },
  { value: "EXECUTING", label: "EXECUTING" },
  { value: "MITIGATED", label: "MITIGATED" },
  { value: "RESOLVED", label: "RESOLVED" },
  { value: "REJECTED", label: "REJECTED" },
];

const SEVERITY_OPTIONS: Array<{ value: "" | IncidentSeverity; label: string }> = [
  { value: "", label: "All severities" },
  { value: "P0", label: "P0 — Critical" },
  { value: "P1", label: "P1 — High" },
  { value: "P2", label: "P2 — Medium" },
  { value: "P3", label: "P3 — Low" },
];

export function IncidentFilters({
  statusFilter, severityFilter, setStatusFilter, setSeverityFilter, total,
  waitingApprovalCount, activeEscalatedCount, isLoading, handleRefresh,
}: {
  statusFilter: "" | IncidentStatus;
  severityFilter: "" | IncidentSeverity;
  setStatusFilter: (value: "" | IncidentStatus) => void;
  setSeverityFilter: (value: "" | IncidentSeverity) => void;
  total: number;
  waitingApprovalCount: number;
  activeEscalatedCount: number;
  isLoading: boolean;
  handleRefresh: () => void;
}) {
  return (
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-none border border-[var(--color-charcoal)]/30 bg-[var(--color-white)] p-3.5">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.12em] text-[var(--color-muted-on-light)]">
            <Filter size={13} aria-hidden="true" />
            <span>Filter</span>
          </span>

          <label className="flex items-center gap-2">
            <span className="sr-only">Filter by status</span>
            <select
              value={statusFilter}
              onChange={(event) =>
                setStatusFilter(event.target.value as "" | IncidentStatus)
              }
              className="h-9 cursor-pointer rounded-none border border-[var(--color-charcoal)] bg-[var(--color-paper)] px-2.5 font-mono text-[11px] font-semibold text-[var(--color-charcoal)] outline-none focus:bg-[var(--color-white)]"
            >
              {STATUS_OPTIONS.map((opt) => (
                <option key={opt.value || "ALL"} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>

          <label className="flex items-center gap-2">
            <span className="sr-only">Filter by severity</span>
            <select
              value={severityFilter}
              onChange={(event) =>
                setSeverityFilter(event.target.value as "" | IncidentSeverity)
              }
              className="h-9 cursor-pointer rounded-none border border-[var(--color-charcoal)] bg-[var(--color-paper)] px-2.5 font-mono text-[11px] font-semibold text-[var(--color-charcoal)] outline-none focus:bg-[var(--color-white)]"
            >
              {SEVERITY_OPTIONS.map((opt) => (
                <option key={opt.value || "ALL"} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>

          {(statusFilter || severityFilter) && (
            <button
              type="button"
              onClick={() => {
                setStatusFilter("");
                setSeverityFilter("");
              }}
              className="min-h-9 cursor-pointer rounded-none border border-[var(--color-charcoal)] bg-[var(--color-soft-gray)] px-2.5 font-mono text-[10px] font-bold uppercase tracking-[0.08em]"
            >
              Clear filters
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-[0.08em]">
            <span className="px-1 py-1">
              Total: {total}
            </span>
            <span className="px-1 py-1">
              Awaiting approval: {waitingApprovalCount}
            </span>
            <span className="px-1 py-1">
              Active escalations: {activeEscalatedCount}
            </span>
          </div>

          <button
            type="button"
            onClick={handleRefresh}
            disabled={isLoading}
            className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-none border border-[var(--color-charcoal)] bg-[var(--color-paper)] px-3 font-mono text-[10px] font-bold uppercase tracking-[0.08em] hover:bg-[var(--color-sage)] disabled:cursor-wait disabled:opacity-65"
          >
            <RefreshCw
              size={12}
              className={isLoading ? "animate-spin" : ""}
              aria-hidden="true"
            />
            <span>Refresh</span>
          </button>
        </div>
      </section>
  );
}
