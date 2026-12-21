"use client";

import { LoadingSkeleton } from "@/components/ui/loading-skeleton";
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
import { EvidencePanels } from "@/components/incidents/evidence-panels";
import { LiveAgentTrace } from "@/components/incidents/live-agent-trace";
import { PostmortemCard } from "@/components/incidents/postmortem-card";
import { ResolvePanel, type ResolvedIncidentNotice } from "@/components/incidents/resolve-panel";
import type { IncidentDetail, LiveEscalationOverride } from "@/components/incidents/types";
import { WorkspaceShell, useWorkspaceAuth } from "@/components/workspace/workspace-shell";
import { api } from "@/lib/api-client";
import { extractApiError, getAuthHeaders } from "@/lib/auth";

function IncidentDetailContent() {
  const params = useParams<{ id: string }>();
  const incidentId = params?.id ?? "";
  return <IncidentDetails key={incidentId} incidentId={incidentId} />;
}

function IncidentDetails({ incidentId }: { incidentId: string }) {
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
  const [resolvedNotice, setResolvedNotice] = useState<ResolvedIncidentNotice | null>(null);

  useEffect(() => {
    let active = true;

    async function fetchDetail() {
      if (!incidentId) {
        if (active) {
          setLoadError({ statusCode: 400, message: "Invalid incident ID." });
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
              ? "The incident was not found or was reset."
              : response.status === 400
                ? "Invalid incident ID format."
                : "Could not load the incident.";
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
            message: "Could not reach the TRIASE server.",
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

  const handleInvestigationStart = () => {
    setIncident((current) => {
      if (!current) return current;

      return {
        ...current,
        status: "INVESTIGATING",
        mitigatedAt: null,
        resolvedAt: null,
        recoveryCheck: null,
        postmortem: null,
        immediateMitigation: null,
        githubEvidence: null,
        matchedRunbooks: null,
        rootCause: null,
        confidence: null,
        proposedPatch: null,
        escalatedAt: null,
        escalationReason: null,
        escalationSource: null,
      };
    });
    setLiveEscalation(null);
    setResolvedNotice(null);
  };

  if (isLoading && !incident) {
    return <LoadingSkeleton label="Loading incident" />;
  }

  if (loadError || !incident) {
    return (
      <div className="mx-auto max-w-xl rounded-none border border-[var(--color-charcoal)] bg-[var(--color-white)] p-6">
        <div className="mb-3 flex items-center gap-2 font-mono text-xs font-extrabold uppercase tracking-[0.12em]">
          <AlertCircle size={16} aria-hidden="true" />
          <span>
            {loadError?.statusCode
              ? `ERROR HTTP ${loadError.statusCode}`
              : "COULD NOT LOAD INCIDENT"}
          </span>
        </div>
        <p className="mt-0 mb-5 text-sm leading-relaxed text-[var(--color-muted-on-light)]">
          {loadError?.message ?? "Incident not found."}
        </p>
        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href="/incidents"
            className="inline-flex min-h-10 items-center gap-1.5 rounded-none border border-[var(--color-charcoal)] bg-[var(--color-sage)] px-4 font-mono text-[10px] font-bold uppercase tracking-[0.1em] text-[var(--color-charcoal)] no-underline"
          >
            <ArrowLeft size={13} aria-hidden="true" />
            <span>Back to Incident Inbox</span>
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
            <span>Retry</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <IncidentHeader
        incident={incident}
        liveEscalation={liveEscalation}
        onReload={triggerReload}
      />

      {resolvedNotice && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-none border border-[var(--color-charcoal)] bg-[var(--color-sage)] p-4"
        >
          <div className="flex items-start gap-2.5 font-mono text-xs font-semibold">
            <CheckCircle2 size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
            <div>
              <strong className="block uppercase">
                Incident {incident.code} resolved
              </strong>
              <span>
                {resolvedNotice.remainingActiveIncidents > 0
                  ? "The service still has active incidents."
                  : resolvedNotice.serviceRestoredToOperational
                    ? "The service registry is marked operational."
                    : "Resolution was recorded."}
                {resolvedNotice.confirmedUnverified ? " Recovery verification was incomplete at closure." : ""}
                {resolvedNotice.runbookTitle
                  ? ` Runbook "${resolvedNotice.runbookTitle}" was archived.`
                  : ""}
              </span>
            </div>
          </div>

          {resolvedNotice.runbookTitle && (
            <Link
              href="/runbooks"
              className="inline-flex min-h-9 items-center gap-1.5 rounded-none border border-[var(--color-charcoal)] bg-[var(--color-charcoal)] px-3.5 font-mono text-[10px] font-bold uppercase tracking-[0.1em] text-[var(--color-paper)] no-underline"
            >
              <BookOpen size={13} aria-hidden="true" />
              <span>View runbooks</span>
              <ArrowUpRight size={13} aria-hidden="true" />
            </Link>
          )}
        </div>
      )}

      <div className="grid min-w-0 items-start gap-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
        <div className="grid min-w-0 gap-4">
          <section className="min-w-0 border border-[var(--color-charcoal)] bg-white p-4 sm:p-5" aria-labelledby="incident-evidence">
            <h2 id="incident-evidence" className="text-base font-bold">Incident evidence</h2>
            <p className="mt-2 wrap-anywhere text-sm leading-relaxed">{incident.description}</p>
            {incident.stackTrace && (
              <details className="mt-4 min-w-0 border-t border-[var(--color-charcoal)]/30 pt-3">
                <summary className="cursor-pointer font-mono text-xs font-semibold">Stack trace</summary>
                <pre tabIndex={0} aria-label="Stack trace" className="mt-3 max-w-full overflow-x-auto bg-[var(--color-charcoal)] p-3 font-mono text-xs text-[var(--color-paper)]">
                  <code>{incident.stackTrace}</code>
                </pre>
              </details>
            )}
          </section>
          <LiveAgentTrace
            incident={incident}
            onLiveEscalation={setLiveEscalation}
            onInvestigationStart={handleInvestigationStart}
            onInvestigationError={triggerReload}
            onInvestigationReady={triggerReload}
          />
          <EvidencePanels incident={incident} />
        </div>
        <div className="grid min-w-0 gap-4">
          {incident.status === "MITIGATED" && (
            <ResolvePanel
              incident={incident}
              userRole={user.role}
              onReload={triggerReload}
              onRecoveryChecked={(recoveryCheck) => {
                setIncident((current) => current?.status === "MITIGATED"
                  ? { ...current, recoveryCheck }
                  : current);
              }}
              onResolved={(result) => {
                setResolvedNotice(result);
                triggerReload();
              }}
            />
          )}

          {incident.status === "RESOLVED" && incident.postmortem && (
            <PostmortemCard postmortem={incident.postmortem} />
          )}

          {incident.status !== "INVESTIGATING" && (
            <HitlActionGate
              incident={incident}
              userRole={user.role}
              onReload={triggerReload}
            />
          )}
        </div>
      </div>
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
