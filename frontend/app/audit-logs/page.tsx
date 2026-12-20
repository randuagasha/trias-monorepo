"use client";

import { AlertBanner } from "@/components/ui/alert-banner";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { LoadingSkeleton } from "@/components/ui/loading-skeleton";
import Link from "next/link";
import { useEffect, useState } from "react";
import {
  ArrowUpRight,
  ChevronDown,
  ChevronRight,
  Clock,
  FileClock,
  Filter,
  RefreshCw,
  User,
} from "lucide-react";
import { WorkspaceShell, useWorkspaceAuth } from "@/components/workspace/workspace-shell";
import { api } from "@/lib/api-client";
import { extractApiError, getAuthHeaders } from "@/lib/auth";
import { formatTimestamp } from "@/lib/incident-ui";

interface AuditLogItem {
  id: string;
  actorId: string | null;
  actorRole: string;
  actorName: string | null;
  actorEmail: string | null;
  incidentId: string | null;
  incidentCode: string | null;
  action: string;
  metadata: Record<string, unknown>;
  createdAt: string | Date;
}

interface IncidentOption {
  id: string;
  code: string;
  title: string;
  status: string;
}

function getActionBadgeStyle(action: string): string {
  const upper = action.toUpperCase();
  if (
    upper.includes("ESCALAT") ||
    upper.includes("FAIL") ||
    upper.includes("REJECT")
  ) {
    return "bg-[var(--color-dusty-rose)] text-[var(--color-charcoal)]";
  }
  if (
    upper.includes("RESOLVED") ||
    upper.includes("EXECUTED") ||
    upper.includes("ARCHIVED")
  ) {
    return "bg-[var(--color-sage)] text-[var(--color-charcoal)]";
  }
  if (
    upper.includes("INVESTIGAT") ||
    upper.includes("SIMULAT") ||
    upper.includes("SERVICE")
  ) {
    return "bg-[var(--color-powder-blue)] text-[var(--color-charcoal)]";
  }
  return "bg-[var(--color-paper)] text-[var(--color-charcoal)]";
}

function getRoleBadgeStyle(role: string): string {
  if (role === "TECH_LEAD") {
    return "bg-[var(--color-sage)]";
  }
  if (role === "DEVELOPER") {
    return "bg-[var(--color-powder-blue)]";
  }
  return "bg-[var(--color-soft-gray)]";
}

function AuditLogsConsoleContent() {
  const { demoResetVersion } = useWorkspaceAuth();

  const [incidentFilter, setIncidentFilter] = useState("");
  const [incidentOptions, setIncidentOptions] = useState<IncidentOption[]>([]);
  const [logs, setLogs] = useState<AuditLogItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});

  useEffect(() => {
    let active = true;

    async function fetchIncidentOptions() {
      try {
        const response = await api.api.incidents.get({
          headers: getAuthHeaders(),
        });
        if (!active || response.error || !response.data?.items) {
          return;
        }
        const mapped: IncidentOption[] = response.data.items.map((item) => ({
          id: item.id,
          code: item.code,
          title: item.title,
          status: item.status,
        }));
        setIncidentOptions(mapped);
      } catch {
        // The incident filter is optional. Audit logs remain available.
      }
    }

    void fetchIncidentOptions();
    return () => {
      active = false;
    };
  }, [demoResetVersion, reloadTick]);

  useEffect(() => {
    let active = true;

    async function fetchAuditLogs() {
      try {
        const response = await api.api["audit-logs"].get({
          headers: getAuthHeaders(),
          query: incidentFilter ? { incidentId: incidentFilter } : {},
        });

        if (!active) return;

        if (response.error || !response.data?.items) {
          setLoadError(
            extractApiError(response.error, "Could not load audit logs."),
          );
          return;
        }

        setLoadError(null);
        setLogs(response.data.items as AuditLogItem[]);
      } catch {
        if (active) {
          setLoadError("Could not reach the TRIASE server.");
        }
      } finally {
        if (active) {
          setIsLoading(false);
        }
      }
    }

    void fetchAuditLogs();
    return () => {
      active = false;
    };
  }, [incidentFilter, demoResetVersion, reloadTick]);

  const handleRefresh = () => {
    setIsLoading(true);
    setLoadError(null);
    setReloadTick((prev) => prev + 1);
  };

  const toggleMetadata = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Audit Logs" description="Review incident decisions and workspace activity.">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-2 rounded-none border border-[var(--color-charcoal)] bg-[var(--color-white)] px-2.5 py-1.5">
            <Filter size={13} aria-hidden="true" />
            <label htmlFor="audit-incident-filter" className="sr-only">
              Filter by incident
            </label>
            <select
              id="audit-incident-filter"
              value={incidentFilter}
              onChange={(e) => {
                setIsLoading(true);
                setIncidentFilter(e.target.value);
              }}
              className="min-w-0 max-w-full sm:max-w-[260px] cursor-pointer border-0 bg-transparent font-mono text-[11px] font-semibold outline-none"
            >
              <option value="">All incidents and system actions</option>
              {incidentOptions.map((inc) => (
                <option key={inc.id} value={inc.id}>
                  {inc.code} — {inc.title.slice(0, 42)}
                </option>
              ))}
            </select>
          </div>

          {incidentFilter && (
            <button
              type="button"
              onClick={() => {
                setIsLoading(true);
                setIncidentFilter("");
              }}
              className="min-h-9 cursor-pointer rounded-none border border-[var(--color-charcoal)] bg-[var(--color-soft-gray)] px-3 font-mono text-[10px] font-bold uppercase"
            >
              Clear filters
            </button>
          )}

          <button
            type="button"
            onClick={handleRefresh}
            disabled={isLoading}
            className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-none border border-[var(--color-charcoal)] bg-[var(--color-white)] px-3 font-mono text-[10px] font-bold uppercase tracking-[0.08em] hover:bg-[var(--color-sage)] disabled:cursor-wait disabled:opacity-65"
          >
            <RefreshCw
              size={12}
              className={isLoading ? "animate-spin" : ""}
              aria-hidden="true"
            />
            <span>Refresh</span>
          </button>
        </div>
      </PageHeader>

      {loadError && (
        <AlertBanner action={
          <button
            type="button"
            onClick={handleRefresh}
            className="min-h-8 cursor-pointer rounded-none border border-[var(--color-charcoal)] bg-[var(--color-paper)] px-3 font-mono text-[10px] font-bold uppercase"
          >
            Retry
          </button>
        }>{loadError}</AlertBanner>
      )}

      {isLoading ? (
        <LoadingSkeleton />
      ) : logs.length === 0 ? (
        <EmptyState title="No audit entries match this filter" />
      ) : (
        <div className="rounded-none border border-[var(--color-charcoal)] bg-[var(--color-white)]">
          <div className="flex items-center justify-between border-b border-[var(--color-charcoal)] bg-[var(--color-charcoal)] px-4 py-2.5 font-mono text-[10px] font-bold uppercase tracking-[0.12em] text-[var(--color-paper)]">
            <span className="inline-flex items-center gap-2">
              <FileClock size={13} aria-hidden="true" />
              <span>IMMUTABLE AUDIT STREAM ({logs.length} ENTRIES)</span>
            </span>
            <span>LATEST FIRST</span>
          </div>

          <ol className="m-0 flex list-none flex-col divide-y divide-[var(--color-charcoal)]/30 p-0">
            {logs.map((entry) => {
              const isExpanded = Boolean(expandedIds[entry.id]);
              const metadataKeys = Object.keys(entry.metadata ?? {});
              const actorDisplay = entry.actorName ?? entry.actorRole ?? "SYSTEM";

              return (
                <li key={entry.id} className="p-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-none border border-[var(--color-charcoal)] px-2 py-0.5 font-mono text-[10px] font-extrabold uppercase tracking-[0.06em] ${getActionBadgeStyle(entry.action)}`}
                      >
                        {entry.action}
                      </span>

                      <span className="inline-flex items-center gap-1 font-mono text-xs font-bold">
                        <User size={12} aria-hidden="true" />
                        <span>{actorDisplay}</span>
                      </span>

                      <span
                        className={`rounded-none border border-[var(--color-charcoal)] px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase ${getRoleBadgeStyle(entry.actorRole)}`}
                      >
                        {entry.actorRole}
                      </span>

                      {entry.incidentId && entry.incidentCode && (
                        <Link
                          href={`/incidents/${entry.incidentId}`}
                          className="inline-flex items-center gap-1 rounded-none border border-[var(--color-charcoal)] bg-[var(--color-paper)] px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-[var(--color-charcoal)] no-underline hover:bg-[var(--color-sage)]"
                        >
                          <span>{entry.incidentCode}</span>
                          <ArrowUpRight size={11} aria-hidden="true" />
                        </Link>
                      )}
                    </div>

                    <div className="flex items-center gap-3">
                      <span className="inline-flex items-center gap-1 font-mono text-[10px] font-semibold text-[var(--color-muted-on-light)]">
                        <Clock size={11} aria-hidden="true" />
                        <span>{formatTimestamp(entry.createdAt)}</span>
                      </span>

                      {metadataKeys.length > 0 && (
                        <button
                          type="button"
                          onClick={() => toggleMetadata(entry.id)}
                          aria-expanded={isExpanded}
                          className="inline-flex min-h-7 cursor-pointer items-center gap-1 rounded-none border border-[var(--color-charcoal)] bg-[var(--color-paper)] px-2 font-mono text-[10px] font-bold uppercase hover:bg-[var(--color-powder-blue)]"
                        >
                          {isExpanded ? (
                            <ChevronDown size={12} aria-hidden="true" />
                          ) : (
                            <ChevronRight size={12} aria-hidden="true" />
                          )}
                          <span>Metadata ({metadataKeys.length})</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {isExpanded && metadataKeys.length > 0 && (
                    <pre className="min-w-0 max-w-full mt-3 mb-0 overflow-x-auto rounded-none border border-[var(--color-charcoal)] bg-[var(--color-charcoal)] p-3 font-mono text-[11px] leading-relaxed text-[var(--color-paper)]">
                      <code>{JSON.stringify(entry.metadata, null, 2)}</code>
                    </pre>
                  )}
                </li>
              );
            })}
          </ol>
        </div>
      )}
    </div>
  );
}

export default function AuditLogsPage() {
  return (
    <WorkspaceShell>
      <AuditLogsConsoleContent />
    </WorkspaceShell>
  );
}
