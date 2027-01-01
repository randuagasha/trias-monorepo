"use client";

import { demoMode } from "@/lib/mode";
import { AlertBanner } from "@/components/ui/alert-banner";
import { EmptyState } from "@/components/ui/empty-state";
import { LoadingSkeleton } from "@/components/ui/loading-skeleton";
import { IncidentCard, type IncidentListItem } from "@/components/incidents/incident-card";
import { IncidentFilters } from "@/components/incidents/incident-filters";
import {
  SimulationToolbar,
  type SimulationScenario,
} from "@/components/incidents/simulation-toolbar";
import Link from "next/link";
import { useEffect, useState } from "react";
import { AlertCircle, ArrowUpRight, Check } from "lucide-react";
import { WorkspaceShell, useWorkspaceAuth } from "@/components/workspace/workspace-shell";
import { api } from "@/lib/api-client";
import { extractApiError, getAuthHeaders } from "@/lib/auth";
import { type IncidentSeverity, type IncidentStatus } from "@/lib/incident-ui";

interface BannerNotice {
  tone: "success" | "error";
  message: string;
  incidentId?: string;
  incidentCode?: string;
}

function IncidentsInboxContent() {
  const { user, demoResetVersion } = useWorkspaceAuth();

  const [statusFilter, setStatusFilter] = useState<"" | IncidentStatus>("");
  const [severityFilter, setSeverityFilter] = useState<"" | IncidentSeverity>("");
  const [search, setSearch] = useState("");
  const [items, setItems] = useState<IncidentListItem[]>([]);
  const [settledRequest, setSettledRequest] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [simulatingScenario, setSimulatingScenario] = useState<SimulationScenario | null>(null);
  const [banner, setBanner] = useState<BannerNotice | null>(null);

  const [reloadTick, setReloadTick] = useState(0);
  const requestKey = [statusFilter, severityFilter, demoResetVersion, reloadTick].join(":");
  const isLoading = settledRequest !== requestKey;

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
          setErrorMessage("Server TRIASE tidak dapat dihubungi.");
        }
      } finally {
        if (active) {
          setSettledRequest(requestKey);
        }
      }
    }

    void fetchIncidents();
    return () => {
      active = false;
    };
  }, [statusFilter, severityFilter, requestKey]);

  const handleRefresh = () => {
    setReloadTick((prev) => prev + 1);
  };

  const handleSimulate = async (scenario: SimulationScenario) => {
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
          : "Terlalu banyak permintaan simulasi (429). Coba lagi sebentar lagi.";
        setBanner({
          tone: "error",
          message: extractApiError(response.error, fallbackMsg),
        });
        return;
      }

      if (response.error || !response.data?.item) {
        setBanner({
          tone: "error",
          message: extractApiError(response.error, "Simulasi insiden gagal dibuat."),
        });
        return;
      }

      const created = response.data.item;
      setBanner({
        tone: "success",
        message: `Insiden simulasi ${created.code} (${created.severity}) berhasil dibuat dengan status Baru.`,
        incidentId: created.id,
        incidentCode: created.code,
      });
      setReloadTick((prev) => prev + 1);
    } catch {
      setBanner({
        tone: "error",
        message: "Server tidak dapat dihubungi untuk memulai simulasi.",
      });
    } finally {
      setSimulatingScenario(null);
    }
  };

  const searchTerm = search.trim().toLocaleLowerCase("id");
  const hasFilters = Boolean(searchTerm || statusFilter || severityFilter);
  const visibleItems = searchTerm
    ? items.filter((item) =>
        [item.code, item.title, item.service?.name, item.service?.slug].some((field) =>
          field?.toLocaleLowerCase("id").includes(searchTerm),
        ),
      )
    : items;
  const canShowResults = !isLoading && !errorMessage;
  const activeCount = visibleItems.filter(
    (item) => item.status !== "RESOLVED" && item.status !== "REJECTED",
  ).length;
  const activeEscalatedCount = visibleItems.filter(
    (item) =>
      item.escalatedAt !== null &&
      (item.status === "OPEN" ||
        item.status === "INVESTIGATING" ||
        item.status === "WAITING_APPROVAL"),
  ).length;

  const waitingApprovalCount = visibleItems.filter(
    (item) => item.status === "WAITING_APPROVAL",
  ).length;
  const clearFilters = () => {
    setSearch("");
    setStatusFilter("");
    setSeverityFilter("");
    if (statusFilter || severityFilter) handleRefresh();
  };

  return (
    <div className="register">
      <header className="register-masthead">
        <div className="register-intro" data-scroll-reveal="rise">
          <h1>Daftar Insiden</h1>
          <p>
            Cek insiden aktif, tenggat SLA, dan mana yang perlu ditangani dulu.
          </p>
        </div>
        <dl className="register-summary" aria-label="Ringkasan hasil saat ini">
          <div>
            <dt>Insiden aktif</dt>
            <dd>{canShowResults ? activeCount : "—"}</dd>
          </div>
          <div>
            <dt>
              <Link href="/incidents/approvals" className="register-approval-link">
                Menunggu persetujuan <ArrowUpRight size={13} aria-hidden="true" />
              </Link>
            </dt>
            <dd>{canShowResults ? waitingApprovalCount : "—"}</dd>
          </div>
          <div>
            <dt>Eskalasi aktif</dt>
            <dd>{canShowResults ? activeEscalatedCount : "—"}</dd>
          </div>
        </dl>
      </header>

      {demoMode && user.hasManagedIntegrations && (
        <div className="register-operations">
          <SimulationToolbar scenario={simulatingScenario} onSimulate={handleSimulate} />
        </div>
      )}

      {banner && (
        <div
          role={banner.tone === "error" ? "alert" : "status"}
          className={`flex flex-wrap items-center justify-between gap-3 rounded-none border border-[var(--color-charcoal)] px-4 py-3 ${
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
              className={
                "inline-flex min-h-8 items-center gap-1.5 rounded-none border " +
                "border-[var(--color-charcoal)] bg-[var(--color-charcoal)] px-3 " +
                "font-mono text-[10px] font-bold uppercase tracking-[0.08em] " +
                "text-[var(--color-paper)] no-underline"
              }
            >
              <span>Buka investigasi {banner.incidentCode}</span>
              <ArrowUpRight size={13} aria-hidden="true" />
            </Link>
          )}
        </div>
      )}

      <IncidentFilters
        search={search}
        setSearch={setSearch}
        statusFilter={statusFilter}
        severityFilter={severityFilter}
        setStatusFilter={(value) => {
          setStatusFilter(value);
          handleRefresh();
        }}
        setSeverityFilter={(value) => {
          setSeverityFilter(value);
          handleRefresh();
        }}
        hasFilters={hasFilters}
        onReset={clearFilters}
        isLoading={isLoading}
        handleRefresh={handleRefresh}
      />

      {isLoading ? (
        <div className="register-state">
          <LoadingSkeleton label="Memuat daftar insiden" />
        </div>
      ) : errorMessage ? (
        <AlertBanner
          action={
            <button
              type="button"
              onClick={handleRefresh}
              className={
                "min-h-8 cursor-pointer rounded-none border " +
                "border-[var(--color-charcoal)] bg-[var(--color-paper)] px-3 font-mono " +
                "text-[10px] font-bold uppercase tracking-[0.08em]"
              }
            >
              Coba lagi
            </button>
          }
        >
          {errorMessage}
        </AlertBanner>
      ) : visibleItems.length === 0 ? (
        <div className="register-state">
          <EmptyState title={hasFilters ? "Tidak ada hasil yang cocok" : "Belum ada insiden"}>
            {hasFilters ? (
              <>
                <p>Coba kata kunci lain atau hapus filter.</p>
                <button type="button" className="case-button mt-3" onClick={clearFilters}>
                  Hapus pencarian dan filter
                </button>
              </>
            ) : (
              <p>Insiden akan muncul setelah aplikasi mengirim laporan. {user.role === "TECH_LEAD" && (
                <Link href="/team#webhook" className="font-semibold underline">Hubungkan aplikasi</Link>
              )}</p>
            )}
          </EmptyState>
        </div>
      ) : (
        <section className="register-list" aria-labelledby="inbox-results">
          <div className="register-results">
            <h2 id="inbox-results" data-scroll-reveal="rise">Daftar insiden</h2>
            <p role="status">
              {visibleItems.length} insiden{hasFilters ? " sesuai pencarian dan filter" : ""}
            </p>
          </div>
          <div className="register-column-head" aria-hidden="true">
            <span>Insiden</span>
            <span>Keparahan / Status</span>
            <span>Layanan</span>
            <span>SLA</span>
            <span>Dilaporkan</span>
          </div>
          <ul role="list">
            {visibleItems.map((item) => (
              <IncidentCard key={item.id} item={item} />
            ))}
          </ul>
        </section>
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
