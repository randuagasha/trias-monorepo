import { Filter, RefreshCw } from "lucide-react";
import type { IncidentSeverity,IncidentStatus } from "@/lib/incident-ui";

const STATUS_OPTIONS: Array<{ value: "" | IncidentStatus; label: string }> = [
  { value: "", label: "Semua status" },
  { value: "OPEN", label: "OPEN" },
  { value: "INVESTIGATING", label: "INVESTIGATING" },
  { value: "WAITING_APPROVAL", label: "WAITING_APPROVAL" },
  { value: "EXECUTING", label: "EXECUTING" },
  { value: "MITIGATED", label: "MITIGATED" },
  { value: "RESOLVED", label: "RESOLVED" },
  { value: "REJECTED", label: "REJECTED" },
];

const SEVERITY_OPTIONS: Array<{ value: "" | IncidentSeverity; label: string }> = [
  { value: "", label: "Semua tingkat" },
  { value: "P0", label: "P0 · Kritis" },
  { value: "P1", label: "P1 · Tinggi" },
  { value: "P2", label: "P2 · Sedang" },
  { value: "P3", label: "P3 · Rendah" },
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
      <section className="register-controls" aria-label="Filter dan ringkasan insiden">
        <div className="register-filters">
          <span className="case-label register-filter-label">
            <Filter size={13} aria-hidden="true" />
            <span>Filter kasus</span>
          </span>

          <label className="flex items-center gap-2">
            <span className="sr-only">Filter menurut status</span>
            <select
              value={statusFilter}
              data-filtered={Boolean(statusFilter)}
              onChange={(event) =>
                setStatusFilter(event.target.value as "" | IncidentStatus)
              }
              className="case-select"
            >
              {STATUS_OPTIONS.map((opt) => (
                <option key={opt.value || "ALL"} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>

          <label className="flex items-center gap-2">
            <span className="sr-only">Filter menurut tingkat keparahan</span>
            <select
              value={severityFilter}
              data-filtered={Boolean(severityFilter)}
              onChange={(event) =>
                setSeverityFilter(event.target.value as "" | IncidentSeverity)
              }
              className="case-select"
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
              className="case-button"
            >
              Hapus filter
            </button>
          )}
        </div>

        <div className="register-controls-end">
          <dl className="register-summary" aria-label={`Ringkasan dari ${total} insiden`}>
            <div><dt>Menunggu persetujuan</dt><dd>{isLoading ? "—" : waitingApprovalCount}</dd></div>
            <div><dt>Eskalasi aktif</dt><dd>{isLoading ? "—" : activeEscalatedCount}</dd></div>
          </dl>

          <button
            type="button"
            onClick={handleRefresh}
            disabled={isLoading}
            className="case-button"
          >
            <RefreshCw
              size={12}
              className={isLoading ? "animate-spin" : ""}
              aria-hidden="true"
            />
            <span>Muat ulang</span>
          </button>
        </div>
      </section>
  );
}
