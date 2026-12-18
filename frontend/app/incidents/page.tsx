"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  ArrowUpRight,
  Check,
  Clock,
  Filter,
  Flame,
  Loader2,
  RefreshCw,
  Server,
  Sparkles,
  Zap,
} from "lucide-react";
import {
  WorkspaceShell,
  useWorkspaceAuth,
} from "@/components/workspace/workspace-shell";
import { api } from "@/lib/api-client";
import { extractApiError, getAuthHeaders } from "@/lib/auth";
import {
  ESCALATION_SOURCE_LABEL,
  SEVERITY_BADGE_CLASS,
  SLA_BADGE_CLASS,
  SLA_STATE_LABEL,
  STATUS_BADGE_CLASS,
  formatRemainingDuration,
  formatTimestamp,
  type EscalationSource,
  type IncidentSeverity,
  type IncidentStatus,
  type SlaState,
} from "@/lib/incident-ui";

interface IncidentListItem {
  id: string;
  code: string;
  source: string;
  title: string;
  description: string;
  status: IncidentStatus;
  severity: IncidentSeverity;
  commitSha: string | null;
  confidence: number | null;
  affectedRequests: number;
  escalatedAt: string | Date | null;
  escalationReason: string | null;
  escalationSource: EscalationSource | null;
  createdAt: string | Date;
  service: {
    id: string;
    slug: string;
    name: string;
    criticality: IncidentSeverity;
    healthStatus: string;
  } | null;
  sla: {
    targetMinutes: number;
    deadlineAt: string;
    remainingSeconds: number;
    isBreached: boolean;
    state: SlaState;
  };
}

const STATUS_OPTIONS: Array<{ value: "" | IncidentStatus; label: string }> = [
  { value: "", label: "Semua Status" },
  { value: "OPEN", label: "OPEN" },
  { value: "INVESTIGATING", label: "INVESTIGATING" },
  { value: "WAITING_APPROVAL", label: "WAITING_APPROVAL" },
  { value: "EXECUTING", label: "EXECUTING" },
  { value: "MITIGATED", label: "MITIGATED" },
  { value: "RESOLVED", label: "RESOLVED" },
  { value: "REJECTED", label: "REJECTED" },
];

const SEVERITY_OPTIONS: Array<{ value: "" | IncidentSeverity; label: string }> = [
  { value: "", label: "Semua Severity" },
  { value: "P0", label: "P0 — Kritis" },
  { value: "P1", label: "P1 — Tinggi" },
  { value: "P2", label: "P2 — Menengah" },
  { value: "P3", label: "P3 — Rendah" },
];

interface BannerNotice {
  tone: "success" | "error";
  message: string;
  incidentId?: string;
  incidentCode?: string;
}

function IncidentsInboxContent() {
  const { demoResetVersion } = useWorkspaceAuth();

  const [statusFilter, setStatusFilter] = useState<"" | IncidentStatus>("");
  const [severityFilter, setSeverityFilter] = useState<"" | IncidentSeverity>("");
  const [items, setItems] = useState<IncidentListItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [simulatingScenario, setSimulatingScenario] = useState<
    "checkout_pool" | "notification_retry" | null
  >(null);
  const [banner, setBanner] = useState<BannerNotice | null>(null);

  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    let active = true;

    async function fetchIncidents() {
      try {
        const response = await api.api.incidents.get({
          headers: getAuthHeaders(),
          query: {
            ...(statusFilter ? { status: statusFilter } : {}),
            ...(severityFilter ? { severity: severityFilter } : {}),
          },
        });

        if (!active) return;

        if (response.error || !response.data?.items) {
          setErrorMessage(
            extractApiError(response.error, "Gagal memuat daftar insiden."),
          );
          return;
        }

        setErrorMessage(null);
        setItems(response.data.items as IncidentListItem[]);
      } catch {
        if (active) {
          setErrorMessage("Tidak dapat terhubung ke server backend TRIASE.");
        }
      } finally {
        if (active) {
          setIsLoading(false);
        }
      }
    }

    void fetchIncidents();
    return () => {
      active = false;
    };
  }, [statusFilter, severityFilter, demoResetVersion, reloadTick]);

  const handleRefresh = () => {
    setIsLoading(true);
    setErrorMessage(null);
    setReloadTick((prev) => prev + 1);
  };

  const handleSimulate = async (
    scenario: "checkout_pool" | "notification_retry",
  ) => {
    if (simulatingScenario) return;
    setSimulatingScenario(scenario);
    setBanner(null);

    try {
      const response = await api.api.incidents.simulate.post(
        { scenario },
        { headers: getAuthHeaders() },
      );

      if (response.status === 429) {
        const retryAfter = response.headers
          ? new Headers(response.headers).get("Retry-After")
          : null;
        const fallbackMsg = retryAfter
          ? `Batas simulasi tercapai (429). Coba lagi dalam ${retryAfter} detik.`
          : "Terlalu banyak permintaan simulasi (429). Tunggu beberapa saat lalu coba lagi.";
        setBanner({
          tone: "error",
          message: extractApiError(response.error, fallbackMsg),
        });
        return;
      }

      if (response.error || !response.data?.item) {
        setBanner({
          tone: "error",
          message: extractApiError(
            response.error,
            "Gagal membuat insiden simulasi.",
          ),
        });
        return;
      }

      const created = response.data.item;
      setBanner({
        tone: "success",
        message: `Insiden simulasi ${created.code} (${created.severity}) berhasil dibuat dengan status OPEN.`,
        incidentId: created.id,
        incidentCode: created.code,
      });
      setReloadTick((prev) => prev + 1);
    } catch {
      setBanner({
        tone: "error",
        message: "Gagal menghubungi server saat memicu simulasi insiden.",
      });
    } finally {
      setSimulatingScenario(null);
    }
  };

  const activeEscalatedCount = items.filter(
    (item) =>
      item.escalatedAt !== null &&
      (item.status === "OPEN" ||
        item.status === "INVESTIGATING" ||
        item.status === "WAITING_APPROVAL"),
  ).length;

  const waitingApprovalCount = items.filter(
    (item) => item.status === "WAITING_APPROVAL",
  ).length;

  return (
    <div className="flex flex-col gap-6">
      <section className="grid grid-cols-1 gap-5 border-b-2 border-[var(--color-charcoal)] pb-6 lg:grid-cols-[1.2fr_0.8fr] lg:items-end">
        <div>
          <p className="mb-2 inline-flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--color-muted-on-light)]">
            <span className="h-px w-6 bg-[var(--color-charcoal)]" aria-hidden="true" />
            <span>OPERATIONAL EXPLORER // 01</span>
          </p>
          <h1 className="m-0 font-sans text-[clamp(34px,4.2vw,54px)] font-[850] uppercase leading-[0.94] tracking-[-0.045em]">
            Incident Inbox
          </h1>
          <p className="mt-2.5 max-w-2xl font-mono text-xs leading-relaxed text-[var(--color-muted-on-light)]">
            Antrean triase produksi terurut prioritas. Insiden aktif yang tereskalasi diposisikan paling atas bersama indikator SLA real-time.
          </p>
        </div>

        <div className="flex flex-col gap-2.5 rounded-none border-2 border-[var(--color-charcoal)] bg-[var(--color-white)] p-4 shadow-[5px_5px_0_var(--color-charcoal)]">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.12em]">
              <Zap size={13} strokeWidth={2.2} aria-hidden="true" />
              <span>Simulasi Insiden Produksi</span>
            </span>
            <span className="font-mono text-[9px] font-semibold uppercase text-[var(--color-muted-on-light)]">
              RATE LIMITED
            </span>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <button
              type="button"
              disabled={simulatingScenario !== null}
              onClick={() => handleSimulate("checkout_pool")}
              className="inline-flex min-h-10 cursor-pointer items-center justify-between gap-2 rounded-none border border-[var(--color-charcoal)] bg-[var(--color-dusty-rose)] px-3 text-left font-mono text-[10px] font-bold uppercase tracking-[0.06em] shadow-[3px_3px_0_var(--color-charcoal)] transition-[transform,box-shadow] duration-120 ease-out hover:-translate-x-px hover:-translate-y-px hover:shadow-[4px_4px_0_var(--color-charcoal)] disabled:cursor-wait disabled:opacity-65 motion-reduce:transition-none"
            >
              <span>
                {simulatingScenario === "checkout_pool"
                  ? "Membuat..."
                  : "P0 · Checkout Pool"}
              </span>
              {simulatingScenario === "checkout_pool" ? (
                <Loader2 size={13} className="animate-spin" aria-hidden="true" />
              ) : (
                <Flame size={13} aria-hidden="true" />
              )}
            </button>
            <button
              type="button"
              disabled={simulatingScenario !== null}
              onClick={() => handleSimulate("notification_retry")}
              className="inline-flex min-h-10 cursor-pointer items-center justify-between gap-2 rounded-none border border-[var(--color-charcoal)] bg-[var(--color-powder-blue)] px-3 text-left font-mono text-[10px] font-bold uppercase tracking-[0.06em] shadow-[3px_3px_0_var(--color-charcoal)] transition-[transform,box-shadow] duration-120 ease-out hover:-translate-x-px hover:-translate-y-px hover:shadow-[4px_4px_0_var(--color-charcoal)] disabled:cursor-wait disabled:opacity-65 motion-reduce:transition-none"
            >
              <span>
                {simulatingScenario === "notification_retry"
                  ? "Membuat..."
                  : "P2 · Notify Storm"}
              </span>
              {simulatingScenario === "notification_retry" ? (
                <Loader2 size={13} className="animate-spin" aria-hidden="true" />
              ) : (
                <Sparkles size={13} aria-hidden="true" />
              )}
            </button>
          </div>
        </div>
      </section>

      {banner && (
        <div
          role={banner.tone === "error" ? "alert" : "status"}
          className={`flex flex-wrap items-center justify-between gap-3 rounded-none border-2 border-[var(--color-charcoal)] px-4 py-3 shadow-[4px_4px_0_var(--color-charcoal)] ${
            banner.tone === "success"
              ? "bg-[var(--color-sage)]"
              : "bg-[var(--color-dusty-rose)]"
          }`}
        >
          <div className="flex items-center gap-2 font-mono text-xs font-semibold">
            {banner.tone === "success" ? (
              <Check size={15} strokeWidth={2.5} aria-hidden="true" />
            ) : (
              <AlertCircle size={15} strokeWidth={2.2} aria-hidden="true" />
            )}
            <span>{banner.message}</span>
          </div>
          {banner.incidentId && (
            <Link
              href={`/incidents/${banner.incidentId}`}
              className="inline-flex min-h-8 items-center gap-1.5 rounded-none border border-[var(--color-charcoal)] bg-[var(--color-charcoal)] px-3 font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[var(--color-paper)] no-underline shadow-[2px_2px_0_var(--color-paper)]"
            >
              <span>Buka Investigasi {banner.incidentCode}</span>
              <ArrowUpRight size={13} aria-hidden="true" />
            </Link>
          )}
        </div>
      )}

      <section className="flex flex-wrap items-center justify-between gap-4 rounded-none border border-[var(--color-charcoal)] bg-[var(--color-white)] p-3.5 shadow-[3px_3px_0_var(--color-charcoal)]">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.12em] text-[var(--color-muted-on-light)]">
            <Filter size={13} aria-hidden="true" />
            <span>Filter</span>
          </span>

          <label className="flex items-center gap-2">
            <span className="sr-only">Filter Status</span>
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
            <span className="sr-only">Filter Severity</span>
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
              Reset Filter
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-[0.08em]">
            <span className="rounded-none border border-[var(--color-charcoal)] bg-[var(--color-paper)] px-2 py-1">
              Total: {items.length}
            </span>
            <span className="rounded-none border border-[var(--color-charcoal)] bg-[var(--color-powder-blue)] px-2 py-1">
              Menunggu Approval: {waitingApprovalCount}
            </span>
            <span className="rounded-none border border-[var(--color-charcoal)] bg-[var(--color-dusty-rose)] px-2 py-1">
              Eskalasi Aktif: {activeEscalatedCount}
            </span>
          </div>

          <button
            type="button"
            onClick={handleRefresh}
            disabled={isLoading}
            className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-none border border-[var(--color-charcoal)] bg-[var(--color-paper)] px-3 font-mono text-[10px] font-bold uppercase tracking-[0.08em] shadow-[2px_2px_0_var(--color-charcoal)] hover:bg-[var(--color-sage)] disabled:cursor-wait disabled:opacity-65"
          >
            <RefreshCw
              size={12}
              className={isLoading ? "animate-spin" : ""}
              aria-hidden="true"
            />
            <span>Muat Ulang</span>
          </button>
        </div>
      </section>

      {errorMessage && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-none border-2 border-[var(--color-charcoal)] bg-[var(--color-dusty-rose)] p-4 shadow-[4px_4px_0_var(--color-charcoal)]"
        >
          <div className="flex items-center gap-2 font-mono text-xs font-semibold">
            <AlertCircle size={16} aria-hidden="true" />
            <span>{errorMessage}</span>
          </div>
          <button
            type="button"
            onClick={handleRefresh}
            className="min-h-8 cursor-pointer rounded-none border border-[var(--color-charcoal)] bg-[var(--color-paper)] px-3 font-mono text-[10px] font-bold uppercase tracking-[0.08em]"
          >
            Coba Lagi
          </button>
        </div>
      )}

      {isLoading ? (
        <div className="flex flex-col gap-3">
          {[1, 2, 3].map((row) => (
            <div
              key={row}
              className="h-28 animate-pulse rounded-none border border-[var(--color-charcoal)] bg-[var(--color-white)] p-4"
            />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-none border-2 border-[var(--color-charcoal)] bg-[var(--color-white)] p-10 text-center shadow-[4px_4px_0_var(--color-charcoal)]">
          <p className="font-mono text-xs font-bold uppercase tracking-[0.12em]">
            Tidak ada insiden yang sesuai filter
          </p>
          <p className="mt-1.5 text-sm text-[var(--color-muted-on-light)]">
            Ubah filter di atas atau picu simulasi insiden untuk memulai investigasi AI.
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-3.5">
          {items.map((item) => {
            const isEscalated = item.escalatedAt !== null;
            return (
              <article
                key={item.id}
                className={`group rounded-none border-2 border-[var(--color-charcoal)] transition-[transform,box-shadow] duration-120 ease-out hover:-translate-x-px hover:-translate-y-px motion-reduce:transition-none ${
                  isEscalated
                    ? "bg-[var(--color-white)] shadow-[5px_5px_0_var(--color-dusty-rose),7px_7px_0_var(--color-charcoal)]"
                    : "bg-[var(--color-white)] shadow-[4px_4px_0_var(--color-charcoal)] hover:shadow-[6px_6px_0_var(--color-charcoal)]"
                }`}
              >
                {isEscalated && (
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-charcoal)] bg-[var(--color-dusty-rose)] px-4 py-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.08em]">
                    <span className="inline-flex items-center gap-1.5">
                      <AlertTriangle size={12} strokeWidth={2.4} aria-hidden="true" />
                      <span>
                        ESCALATED
                        {item.escalationSource
                          ? ` // ${ESCALATION_SOURCE_LABEL[item.escalationSource]}`
                          : ""}
                      </span>
                    </span>
                    <span className="truncate font-medium normal-case tracking-normal">
                      {item.escalationReason ?? "Memerlukan tinjauan cepat Tech Lead"}
                    </span>
                  </div>
                )}

                <div className="grid grid-cols-1 gap-4 p-4 lg:grid-cols-[1fr_auto] lg:items-center">
                  <div className="min-w-0">
                    <div className="mb-2 flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-extrabold tracking-[0.06em]">
                        {item.code}
                      </span>
                      <span
                        className={`rounded-none border border-[var(--color-charcoal)] px-2 py-0.5 font-mono text-[10px] font-bold uppercase ${SEVERITY_BADGE_CLASS[item.severity]}`}
                      >
                        {item.severity}
                      </span>
                      <span
                        className={`rounded-none border border-[var(--color-charcoal)] px-2 py-0.5 font-mono text-[10px] font-bold uppercase ${STATUS_BADGE_CLASS[item.status]}`}
                      >
                        {item.status}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 rounded-none border border-[var(--color-charcoal)] px-2 py-0.5 font-mono text-[10px] font-bold uppercase ${SLA_BADGE_CLASS[item.sla.state]}`}
                      >
                        <Clock size={10} aria-hidden="true" />
                        <span>
                          {SLA_STATE_LABEL[item.sla.state]}
                          {item.sla.state !== "MET"
                            ? ` (${formatRemainingDuration(item.sla.remainingSeconds)})`
                            : ` (${item.sla.targetMinutes}m)`}
                        </span>
                      </span>
                      <span className="font-mono text-[10px] font-semibold uppercase text-[var(--color-muted-on-light)]">
                        {item.source}
                      </span>
                    </div>

                    <Link
                      href={`/incidents/${item.id}`}
                      className="block text-base font-bold leading-snug text-[var(--color-charcoal)] no-underline hover:underline"
                    >
                      {item.title}
                    </Link>

                    <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[var(--color-muted-on-light)]">
                      {item.description}
                    </p>

                    <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[10px] font-semibold text-[var(--color-muted-on-light)]">
                      <span className="inline-flex items-center gap-1 text-[var(--color-charcoal)]">
                        <Server size={11} aria-hidden="true" />
                        <span>
                          {item.service
                            ? `${item.service.name} (${item.service.slug})`
                            : "Layanan belum terpetakan"}
                        </span>
                      </span>
                      <span>Dampak: {item.affectedRequests} req</span>
                      {item.commitSha && <span>Commit: {item.commitSha}</span>}
                      {item.confidence !== null && (
                        <span>Confidence: {item.confidence}%</span>
                      )}
                      <span>Masuk: {formatTimestamp(item.createdAt)}</span>
                    </div>
                  </div>

                  <div className="flex items-center justify-end">
                    <Link
                      href={`/incidents/${item.id}`}
                      className="inline-flex min-h-10 items-center gap-2 rounded-none border border-[var(--color-charcoal)] bg-[var(--color-paper)] px-3.5 font-mono text-[10px] font-bold uppercase tracking-[0.1em] text-[var(--color-charcoal)] no-underline shadow-[2px_2px_0_var(--color-charcoal)] transition-[transform,box-shadow,background-color] duration-120 ease-out hover:-translate-x-px hover:-translate-y-px hover:bg-[var(--color-sage)] hover:shadow-[3px_3px_0_var(--color-charcoal)] motion-reduce:transition-none"
                    >
                      <span>Buka Workspace</span>
                      <ArrowUpRight size={14} strokeWidth={2.2} aria-hidden="true" />
                    </Link>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function IncidentsPage() {
  return (
    <WorkspaceShell>
      <IncidentsInboxContent />
    </WorkspaceShell>
  );
}
