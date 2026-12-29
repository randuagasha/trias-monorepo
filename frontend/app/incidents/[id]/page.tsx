"use client";

import { LoadingSkeleton } from "@/components/ui/loading-skeleton";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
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
import { IncidentNextStep } from "@/components/incidents/incident-next-step";
import { GithubEvidence, RelatedRunbooks } from "@/components/incidents/evidence-panels";
import { LiveAgentTrace } from "@/components/incidents/live-agent-trace";
import { PostmortemCard } from "@/components/incidents/postmortem-card";
import {
  RecoveryDetails,
  ResolvePanel,
  type ResolvedIncidentNotice,
} from "@/components/incidents/resolve-panel";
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
  const [controls, setControls] = useState<HTMLDivElement | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<{
    statusCode?: number;
    message: string;
  } | null>(null);
  const [reloadTick, setReloadTick] = useState(0);
  const [liveEscalation, setLiveEscalation] = useState<LiveEscalationOverride | null>(null);
  const [resolvedNotice, setResolvedNotice] = useState<ResolvedIncidentNotice | null>(null);
  const hasApprovals = Boolean(
    incident && incident.status !== "INVESTIGATING" && incident.approvalRequests.length > 0,
  );
  const followedApprovalLink = useRef(false);

  useEffect(() => {
    if (
      !hasApprovals ||
      loadError ||
      followedApprovalLink.current ||
      window.location.hash !== "#case-decision-title"
    )
      return;
    const heading = document.getElementById("case-decision-title");
    if (heading) {
      followedApprovalLink.current = true;
      heading.scrollIntoView({ block: "start" });
    }
  }, [hasApprovals, loadError]);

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
              ? "Insiden tidak ditemukan atau data demo telah diatur ulang."
              : response.status === 400
                ? "Format ID insiden tidak valid."
                : "Detail insiden gagal dimuat.";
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
            message: "Server TRIASE tidak dapat dihubungi.",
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
    return <LoadingSkeleton label="Memuat detail insiden" />;
  }

  if (loadError || !incident) {
    return (
      <div className="case-load-error" role="alert">
        <div className="mb-3 flex items-center gap-2 font-mono text-xs font-extrabold uppercase tracking-[0.12em]">
          <AlertCircle size={16} aria-hidden="true" />
          <span>
            {loadError?.statusCode
              ? `KESALAHAN HTTP ${loadError.statusCode}`
              : "Insiden gagal dimuat"}
          </span>
        </div>
        <p className="mt-0 mb-5 text-sm leading-relaxed text-[var(--color-muted-on-light)]">
          {loadError?.message ?? "Insiden tidak ditemukan."}
        </p>
        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href="/incidents"
            className={
              "inline-flex min-h-10 items-center gap-1.5 rounded-none border " +
              "border-[var(--color-charcoal)] bg-[var(--color-sage)] px-4 font-mono " +
              "text-[10px] font-bold uppercase tracking-[0.1em] " +
              "text-[var(--color-charcoal)] no-underline"
            }
          >
            <ArrowLeft size={13} aria-hidden="true" />
            <span>Kembali ke daftar insiden</span>
          </Link>
          <button
            type="button"
            onClick={() => {
              setIsLoading(true);
              setLoadError(null);
              triggerReload();
            }}
            className={
              "inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-none " +
              "border border-[var(--color-charcoal)] bg-[var(--color-paper)] px-4 " +
              "font-mono text-[10px] font-bold uppercase tracking-[0.1em]"
            }
          >
            <RefreshCw size={13} aria-hidden="true" />
            <span>Coba lagi</span>
          </button>
        </div>
      </div>
    );
  }

  const hasEvidence = Boolean(
    incident.stackTrace || incident.commitSha || incident.githubEvidence,
  );
  const hasDiagnosis =
    Boolean(incident.rootCause || incident.immediateMitigation || incident.proposedPatch) ||
    incident.confidence !== null;
  const hasRecovery = incident.status === "MITIGATED" || Boolean(incident.recoveryCheck);
  const hasRunbooks = Boolean(incident.matchedRunbooks?.length);
  const postmortem = incident.status === "RESOLVED" ? incident.postmortem : null;

  return (
    <div className="case-file">
      <IncidentHeader
        incident={incident}
        liveEscalation={liveEscalation}
        onReload={triggerReload}
      >
        <IncidentNextStep incident={incident} role={user.role} setControls={setControls} />
      </IncidentHeader>

      {resolvedNotice && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-none border border-[var(--color-charcoal)] bg-[var(--color-sage)] p-4"
        >
          <div className="flex items-start gap-2.5 font-mono text-xs font-semibold">
            <CheckCircle2 size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
            <div>
              <strong className="block uppercase">Insiden {incident.code} selesai</strong>
              <span>
                {resolvedNotice.remainingActiveIncidents > 0
                  ? "Layanan ini masih memiliki insiden aktif."
                  : resolvedNotice.serviceRestoredToOperational
                    ? "Layanan sudah ditandai beroperasi normal."
                    : "Penyelesaian insiden sudah dicatat."}
                {resolvedNotice.confirmedUnverified
                  ? " Pemeriksaan pemulihan belum lengkap saat insiden ditutup."
                  : ""}
                {resolvedNotice.runbookTitle
                  ? ` Runbook "${resolvedNotice.runbookTitle}" sudah disimpan.`
                  : ""}
              </span>
            </div>
          </div>

          {resolvedNotice.runbookTitle && (
            <Link
              href="/runbooks"
              className={
                "inline-flex min-h-9 items-center gap-1.5 rounded-none border " +
                "border-[var(--color-charcoal)] bg-[var(--color-charcoal)] px-3.5 " +
                "font-mono text-[10px] font-bold uppercase tracking-[0.1em] " +
                "text-[var(--color-paper)] no-underline"
              }
            >
              <BookOpen size={13} aria-hidden="true" />
              <span>Lihat runbook</span>
              <ArrowUpRight size={13} aria-hidden="true" />
            </Link>
          )}
        </div>
      )}

      <nav className="case-index" aria-label="Bagian detail insiden">
        <a href="#incident-overview">Ringkasan</a>
        <a href="#case-timeline-title">Kronologi</a>
        {hasEvidence && <a href="#incident-evidence">Bukti</a>}
        {hasRunbooks && <a href="#related-runbooks-heading">Runbook</a>}
        {hasApprovals && <a href="#case-decision-title">Persetujuan</a>}
        {hasRecovery && <a href="#recovery-heading">Pemulihan</a>}
        {postmortem && <a href="#postmortem-heading">Laporan insiden</a>}
      </nav>

      <section className="case-overview" aria-labelledby="incident-overview">
        <div>
          <h2 className="case-section-title" id="incident-overview" data-scroll-reveal="rise">
            Ringkasan insiden
          </h2>
          <p>{incident.description}</p>
        </div>
        {hasDiagnosis && (
          <div className="case-diagnosis">
            <div className="case-section-header">
              <h3 className="case-subtitle">Diagnosis awal AI</h3>
              {incident.confidence !== null && (
                <span className="case-label">Tingkat keyakinan {incident.confidence}%</span>
              )}
            </div>
            {incident.rootCause && <p>{incident.rootCause}</p>}
            {incident.immediateMitigation && (
              <details>
                <summary>Penanganan awal</summary>
                <p>{incident.immediateMitigation}</p>
              </details>
            )}
            {incident.proposedPatch && (
              <details>
                <summary>Usulan perbaikan</summary>
                <pre tabIndex={0} aria-label="Usulan perbaikan">
                  <code>{incident.proposedPatch}</code>
                </pre>
              </details>
            )}
          </div>
        )}
      </section>

      <div className="case-workspace" data-status={incident.status}>
        <div className="case-workspace-column">
          <LiveAgentTrace
            controls={controls}
            incident={incident}
            onLiveEscalation={setLiveEscalation}
            onInvestigationStart={handleInvestigationStart}
            onInvestigationError={triggerReload}
            onInvestigationReady={triggerReload}
          />
          {hasEvidence && (
            <section className="case-evidence case-surface" aria-labelledby="incident-evidence">
              <h2 id="incident-evidence" data-scroll-reveal="rise" className="case-section-title">
                Bukti investigasi
              </h2>
              {incident.commitSha && (
                <p className="case-commit-reference">
                  <span className="case-label">Commit tercatat</span>{" "}
                  <code>{incident.commitSha}</code>
                </p>
              )}
              {incident.stackTrace && (
                <details className="case-evidence-item">
                  <summary>Stack trace</summary>
                  <pre tabIndex={0} aria-label="Stack trace">
                    <code>{incident.stackTrace}</code>
                  </pre>
                </details>
              )}
              {incident.githubEvidence && <GithubEvidence evidence={incident.githubEvidence} />}
            </section>
          )}
          {hasRunbooks && incident.matchedRunbooks && (
            <RelatedRunbooks runbooks={incident.matchedRunbooks} />
          )}
          {postmortem && <PostmortemCard postmortem={postmortem} />}
        </div>
        <div className="case-workspace-column">
          {incident.status === "MITIGATED" ? (
            <ResolvePanel
              incident={incident}
              userRole={user.role}
              onReload={triggerReload}
              onRecoveryChecked={(recoveryCheck) => {
                setIncident((current) =>
                  current?.status === "MITIGATED" ? { ...current, recoveryCheck } : current,
                );
              }}
              onResolved={(result) => {
                setResolvedNotice(result);
                triggerReload();
              }}
            />
          ) : (
            incident.recoveryCheck && (
              <section className="case-surface" aria-labelledby="recovery-heading">
                <h2 id="recovery-heading" data-scroll-reveal="rise" className="case-section-title">
                  Hasil verifikasi pemulihan
                </h2>
                <RecoveryDetails recovery={incident.recoveryCheck} />
              </section>
            )
          )}
          {hasApprovals && (
            <HitlActionGate incident={incident} userRole={user.role} onReload={triggerReload} />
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
