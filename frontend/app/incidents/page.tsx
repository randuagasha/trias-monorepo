"use client";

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
  const { demoResetVersion } = useWorkspaceAuth();

  const [statusFilter, setStatusFilter] = useState<"" | IncidentStatus>("");
  const [severityFilter, setSeverityFilter] = useState<"" | IncidentSeverity>("");
  const [items, setItems] = useState<IncidentListItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [simulatingScenario, setSimulatingScenario] = useState<
    SimulationScenario | null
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
            extractApiError(response.error, "Could not load incidents."),
          );
          return;
        }

        setErrorMessage(null);
        setItems(response.data.items as IncidentListItem[]);
      } catch {
        if (active) {
          setErrorMessage("Could not reach the TRIASE server.");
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
    scenario: SimulationScenario,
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
          ? `Simulation rate limit reached (429). Try again in ${retryAfter} seconds.`
          : "Too many simulation requests (429). Wait a moment and try again.";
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
            "Could not create the simulated incident.",
          ),
        });
        return;
      }

      const created = response.data.item;
      setBanner({
        tone: "success",
        message: `Simulated incident ${created.code} (${created.severity}) created with status OPEN.`,
        incidentId: created.id,
        incidentCode: created.code,
      });
      setReloadTick((prev) => prev + 1);
    } catch {
      setBanner({
        tone: "error",
        message: "Could not reach the server to start the simulation.",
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
    <div className="register">
      <header className="register-masthead">
        <div className="register-intro">
          <h1>Incident<br />Register</h1>
          <p>Tinjau insiden produksi, pantau tenggat SLA, dan buka investigasi dari satu register.</p>
        </div>
        <div className="register-total">
          <span className="case-label">Insiden pada tampilan ini</span>
          <strong>{isLoading ? "—" : items.length}</strong>
          <SimulationToolbar scenario={simulatingScenario} onSimulate={handleSimulate} />
        </div>
      </header>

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
              className="inline-flex min-h-8 items-center gap-1.5 rounded-none border border-[var(--color-charcoal)] bg-[var(--color-charcoal)] px-3 font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[var(--color-paper)] no-underline"
            >
              <span>Open investigation {banner.incidentCode}</span>
              <ArrowUpRight size={13} aria-hidden="true" />
            </Link>
          )}
        </div>
      )}

      <IncidentFilters
        statusFilter={statusFilter}
        severityFilter={severityFilter}
        setStatusFilter={setStatusFilter}
        setSeverityFilter={setSeverityFilter}
        total={items.length}
        waitingApprovalCount={waitingApprovalCount}
        activeEscalatedCount={activeEscalatedCount}
        isLoading={isLoading}
        handleRefresh={handleRefresh}
      />

      {errorMessage && (
        <AlertBanner action={
          <button
            type="button"
            onClick={handleRefresh}
            className="min-h-8 cursor-pointer rounded-none border border-[var(--color-charcoal)] bg-[var(--color-paper)] px-3 font-mono text-[10px] font-bold uppercase tracking-[0.08em]"
          >
            Retry
          </button>
        }>{errorMessage}</AlertBanner>
      )}

      {isLoading ? (
        <div className="register-state"><LoadingSkeleton label="Memuat daftar insiden" /></div>
      ) : items.length === 0 ? (
        <div className="register-state">
          <EmptyState title="Tidak ada insiden yang cocok">Ubah filter atau jalankan simulasi insiden.</EmptyState>
        </div>
      ) : (
        <section className="register-list" aria-label="Daftar insiden">
          <div className="register-column-head" aria-hidden="true">
            <span>Kasus / SLA</span><span>Insiden</span><span>Dampak / Bukti</span><span>Tindakan</span>
          </div>
          {items.map((item) => <IncidentCard key={item.id} item={item} />)}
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
