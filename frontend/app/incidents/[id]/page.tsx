"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  ArrowUpRight,
  BookOpen,
  CheckCircle2,
  RefreshCw,
} from "lucide-react";
import { HitlActionGate } from "@/components/incidents/hitl-action-gate";
import { IncidentHeader } from "@/components/incidents/incident-header";
import { LiveAgentTrace } from "@/components/incidents/live-agent-trace";
import { ResolvePanel } from "@/components/incidents/resolve-panel";
import type {
  IncidentDetail,
  LiveEscalationOverride,
} from "@/components/incidents/types";
import {
  WorkspaceShell,
  useWorkspaceAuth,
} from "@/components/workspace/workspace-shell";
import { api } from "@/lib/api-client";
import { extractApiError, getAuthHeaders } from "@/lib/auth";

function IncidentDetailContent() {
  const params = useParams<{ id: string }>();
  const incidentId = params?.id ?? "";
  const { user, demoResetVersion } = useWorkspaceAuth();

  const [incident, setIncident] = useState<IncidentDetail | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<{
    statusCode?: number;
    message: string;
  } | null>(null);
  const [reloadTick, setReloadTick] = useState(0);
  const [liveEscalation, setLiveEscalation] =
    useState<LiveEscalationOverride | null>(null);
  const [resolvedNotice, setResolvedNotice] = useState<{
    runbookTitle: string | null;
  } | null>(null);

  useEffect(() => {
    let active = true;

    async function fetchDetail() {
      if (!incidentId) {
        if (active) {
          setLoadError({ statusCode: 400, message: "ID insiden tidak valid." });
          setIsLoading(false);
        }
        return;
      }

      try {
        const response = await api.api
          .incidents({ id: incidentId })
          .get({ headers: getAuthHeaders() });

        if (!active) return;

        if (response.error || !response.data?.item) {
          const fallback =
            response.status === 404
              ? "Insiden tidak ditemukan atau sudah direset."
              : response.status === 400
                ? "Format ID insiden tidak valid."
                : "Gagal memuat detail insiden.";
          setIncident(null);
          setLoadError({
            statusCode: response.status,
            message: extractApiError(response.error, fallback),
          });
          return;
        }

        setLoadError(null);
        setIncident(response.data.item as IncidentDetail);
        setLiveEscalation((prev) => {
          const fetched = response.data.item as IncidentDetail;
          if (!fetched.escalatedAt) {
            return null;
          }
          return prev;
        });
      } catch {
        if (active) {
          setLoadError({
            message: "Tidak dapat terhubung ke server backend TRIASE.",
          });
        }
      } finally {
        if (active) {
          setIsLoading(false);
        }
      }
    }

    void fetchDetail();
    return () => {
      active = false;
    };
  }, [incidentId, demoResetVersion, reloadTick]);

  const triggerReload = () => {
    setReloadTick((prev) => prev + 1);
  };

  if (isLoading && !incident) {
    return (
      <div className="flex flex-col gap-5">
        <div className="h-10 w-52 animate-pulse rounded-none border border-[var(--color-charcoal)] bg-[var(--color-white)]" />
        <div className="h-64 animate-pulse rounded-none border-2 border-[var(--color-charcoal)] bg-[var(--color-white)] shadow-[6px_6px_0_var(--color-charcoal)]" />
        <div className="h-52 animate-pulse rounded-none border-2 border-[var(--color-charcoal)] bg-[var(--color-white)] shadow-[6px_6px_0_var(--color-charcoal)]" />
      </div>
    );
  }

  if (loadError || !incident) {
    return (
      <div className="mx-auto max-w-xl rounded-none border-2 border-[var(--color-charcoal)] bg-[var(--color-white)] p-6 shadow-[6px_6px_0_var(--color-charcoal)]">
        <div className="mb-3 flex items-center gap-2 font-mono text-xs font-extrabold uppercase tracking-[0.12em]">
          <AlertCircle size={16} aria-hidden="true" />
          <span>
            {loadError?.statusCode
              ? `ERROR HTTP ${loadError.statusCode}`
              : "GAGAL MEMUAT INSIDEN"}
          </span>
        </div>
        <p className="mt-0 mb-5 text-sm leading-relaxed text-[var(--color-muted-on-light)]">
          {loadError?.message ?? "Insiden tidak ditemukan."}
        </p>
        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href="/incidents"
            className="inline-flex min-h-10 items-center gap-1.5 rounded-none border border-[var(--color-charcoal)] bg-[var(--color-sage)] px-4 font-mono text-[10px] font-bold uppercase tracking-[0.1em] text-[var(--color-charcoal)] no-underline shadow-[3px_3px_0_var(--color-charcoal)]"
          >
            <ArrowLeft size={13} aria-hidden="true" />
            <span>Kembali ke Incident Inbox</span>
          </Link>
          <button
            type="button"
            onClick={() => {
              setIsLoading(true);
              setLoadError(null);
              triggerReload();
            }}
            className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-none border border-[var(--color-charcoal)] bg-[var(--color-paper)] px-4 font-mono text-[10px] font-bold uppercase tracking-[0.1em]"
          >
            <RefreshCw size={13} aria-hidden="true" />
            <span>Coba Lagi</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <IncidentHeader
        incident={incident}
        liveEscalation={liveEscalation}
        onReload={triggerReload}
      />

      {resolvedNotice && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-none border-2 border-[var(--color-charcoal)] bg-[var(--color-sage)] p-4 shadow-[4px_4px_0_var(--color-charcoal)]"
        >
          <div className="flex items-start gap-2.5 font-mono text-xs font-semibold">
            <CheckCircle2 size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
            <div>
              <strong className="block uppercase">
                Insiden {incident.code} Telah Dituntaskan (RESOLVED)
              </strong>
              <span>
                Status layanan terkait dipulihkan menjadi OPERATIONAL.
                {resolvedNotice.runbookTitle
                  ? ` Runbook "${resolvedNotice.runbookTitle}" berhasil diarsipkan.`
                  : ""}
              </span>
            </div>
          </div>

          {resolvedNotice.runbookTitle && (
            <Link
              href="/runbooks"
              className="inline-flex min-h-9 items-center gap-1.5 rounded-none border border-[var(--color-charcoal)] bg-[var(--color-charcoal)] px-3.5 font-mono text-[10px] font-bold uppercase tracking-[0.1em] text-[var(--color-paper)] no-underline shadow-[2px_2px_0_var(--color-paper)]"
            >
              <BookOpen size={13} aria-hidden="true" />
              <span>Lihat di Runbooks</span>
              <ArrowUpRight size={13} aria-hidden="true" />
            </Link>
          )}
        </div>
      )}

      {incident.status === "MITIGATED" && user.role === "TECH_LEAD" && (
        <ResolvePanel
          incident={incident}
          onResolved={(result) => {
            setResolvedNotice(result);
            triggerReload();
          }}
        />
      )}

      <LiveAgentTrace
        incident={incident}
        onLiveEscalation={(esc) => setLiveEscalation(esc)}
        onInvestigationReady={triggerReload}
      />

      <HitlActionGate
        incident={incident}
        userRole={user.role}
        onReload={triggerReload}
      />
    </div>
  );
}

export default function IncidentDetailPage() {
  return (
    <WorkspaceShell>
      <IncidentDetailContent />
    </WorkspaceShell>
  );
}
