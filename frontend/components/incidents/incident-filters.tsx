import { INCIDENT_STATUS_LABEL } from "@/lib/incident-ui";
import { RefreshCw, Search } from "lucide-react";
import type { IncidentSeverity, IncidentStatus } from "@/lib/incident-ui";

const STATUS_OPTIONS: Array<{ value: "" | IncidentStatus; label: string }> = [
  { value: "", label: "Semua status" },
  { value: "OPEN", label: INCIDENT_STATUS_LABEL.OPEN },
  { value: "INVESTIGATING", label: INCIDENT_STATUS_LABEL.INVESTIGATING },
  { value: "WAITING_APPROVAL", label: INCIDENT_STATUS_LABEL.WAITING_APPROVAL },
  { value: "EXECUTING", label: INCIDENT_STATUS_LABEL.EXECUTING },
  { value: "MITIGATED", label: INCIDENT_STATUS_LABEL.MITIGATED },
  { value: "RESOLVED", label: INCIDENT_STATUS_LABEL.RESOLVED },
  { value: "REJECTED", label: INCIDENT_STATUS_LABEL.REJECTED },
];

const SEVERITY_OPTIONS: Array<{ value: "" | IncidentSeverity; label: string }> = [
  { value: "", label: "Semua tingkat" },
  { value: "P0", label: "P0 · Kritis" },
  { value: "P1", label: "P1 · Tinggi" },
  { value: "P2", label: "P2 · Sedang" },
  { value: "P3", label: "P3 · Rendah" },
];

export function IncidentFilters({
  search, setSearch, statusFilter, severityFilter, setStatusFilter,
  setSeverityFilter, hasFilters, onReset, isLoading, handleRefresh,
}: {
  search: string;
  setSearch: (value: string) => void;
  statusFilter: "" | IncidentStatus;
  severityFilter: "" | IncidentSeverity;
  setStatusFilter: (value: "" | IncidentStatus) => void;
  setSeverityFilter: (value: "" | IncidentSeverity) => void;
  hasFilters: boolean;
  onReset: () => void;
  isLoading: boolean;
  handleRefresh: () => void;
}) {
  return (
    <section className="register-controls" aria-label="Pencarian dan filter insiden">
      <label className="register-search">
        <span className="case-label">Cari insiden</span>
        <span className="register-search-field">
          <Search size={17} aria-hidden="true" />
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Kode, judul, atau layanan"
          />
        </span>
      </label>

      <label>
        <span className="case-label">Status insiden</span>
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

      <label>
        <span className="case-label">Tingkat keparahan</span>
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

      <div className="register-controls-end">
        {hasFilters && (
          <button
            type="button"
            onClick={onReset}
            className="case-button"
          >
            Hapus filter
          </button>
        )}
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
