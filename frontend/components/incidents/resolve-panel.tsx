"use client";

import { useState, type FormEvent } from "react";
import {
  Activity,
  AlertCircle,
  BookOpen,
  CheckCircle2,
  ExternalLink,
  Loader2,
} from "lucide-react";
import { needsPricingProbe, recoveryReadiness, requiresPricingCheck } from "../../../backend/src/lib/recovery-readiness";
import { api } from "@/lib/api-client";
import { extractApiError, getAuthHeaders, type UserRole } from "@/lib/auth";
import { readinessLabels, recoveryMessage, systemMessage } from "@/lib/ui-messages";
import { CI_LABEL, formatTimestamp } from "@/lib/incident-ui";
import type { IncidentDetail, IncidentRecoveryCheck } from "./types";

export interface ResolvedIncidentNotice {
  runbookTitle: string | null;
  serviceRestoredToOperational: boolean;
  remainingActiveIncidents: number;
  confirmedUnverified: boolean;
}

interface ResolvePanelProps {
  incident: IncidentDetail;
  userRole: UserRole;
  onRecoveryChecked: (check: IncidentRecoveryCheck) => void;
  onResolved: (result: ResolvedIncidentNotice) => void;
  onReload: () => void;
}

const rupiah = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0,
});

function PricingResults({ result }: { result: NonNullable<IncidentRecoveryCheck["functionalPricing"]> }) {
  const passed = result.cases.filter((item) => item.actual === item.expected).length;
  return (
    <div className="mt-3 min-w-0 border border-[var(--color-charcoal)] p-2.5 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <strong>Checkout Pricing</strong>
        <span className="case-label" data-recovery={result.status === "PASSED" ? "PASSED" : "FAILED"}>
          {result.status === "UNVERIFIED" ? "Belum diverifikasi" : `${passed}/${result.cases.length} lulus`}
        </span>
      </div>
      <p className="mt-2 wrap-anywhere font-mono">GET {result.targetPath} · {result.httpStatus ?? "Tidak ada respons"}</p>
      {result.error ? (
        <p className="mt-2" role="alert">{systemMessage(result.error)}</p>
      ) : (
        <>
          <p className="my-2">Subtotal {rupiah.format(100_000)}</p>
          <table className="w-full table-fixed text-left text-[11px] tabular-nums">
            <thead><tr><th>Diskon</th><th>Seharusnya</th><th>Hasil</th></tr></thead>
            <tbody>
              {result.cases.map(({ discount, actual, expected, error }) => (
                <tr key={discount} className="border-t border-[var(--color-charcoal)]/30">
                  <td className="py-1.5">{rupiah.format(discount)}</td>
                  <td>{rupiah.format(expected)}</td>
                  <td className={actual !== expected ? "bg-[var(--color-dusty-rose)] font-semibold wrap-anywhere" : ""}>
                    {actual === null ? systemMessage(error ?? "") : rupiah.format(actual)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </div>
  );
}

export function RecoveryDetails({ recovery }: { recovery: IncidentRecoveryCheck }) {
  const pr = recovery.prStatus;
  const ci = recovery.pricingCheck;
  const ciLabel = ci?.conclusion ?? ci?.status;
  return (
    <>
      <p className="case-label mt-3" data-recovery={recovery.status}>
        {recovery.status === "PASSED" ? "Layanan merespons normal" : "Pemeriksaan layanan gagal"}
      </p>
      <div className="mt-3 space-y-3 min-w-0">
        <dl className="grid min-w-0 grid-cols-2 gap-3 text-xs">
          <div className="min-w-0">
            <dt className="text-[var(--color-muted-on-light)]">Target</dt>
            <dd className="mt-1 font-mono font-semibold wrap-anywhere">
              GET {recovery.targetPath}
            </dd>
          </div>
          <div>
            <dt className="text-[var(--color-muted-on-light)]">Sampel</dt>
            <dd className="mt-1 font-mono font-semibold">
              {recovery.passedSamples}/{recovery.totalSamples} lulus
            </dd>
          </div>
          <div>
            <dt className="text-[var(--color-muted-on-light)]">Respons HTTP terakhir</dt>
            <dd className="mt-1 font-mono font-semibold">
              {recovery.httpStatus ?? "Tidak ada respons"}
            </dd>
          </div>
          <div>
            <dt className="text-[var(--color-muted-on-light)]">Latensi rata-rata</dt>
            <dd className="mt-1 font-mono font-semibold">
              {recovery.avgLatencyMs === null ? "Belum tersedia" : `${recovery.avgLatencyMs} ms`}
            </dd>
          </div>
        </dl>
        <p className="text-xs text-[var(--color-muted-on-light)]">
          Diperiksa {formatTimestamp(recovery.checkedAt)}. {recoveryMessage(recovery.summary)}
        </p>
        {recovery.error && (
          <p
            role="alert"
            className="border border-[var(--color-charcoal)] bg-[var(--color-dusty-rose)] p-2.5 text-xs wrap-anywhere"
          >
            {recoveryMessage(recovery.error)}
          </p>
        )}
      </div>
      {recovery.functionalPricing && <PricingResults result={recovery.functionalPricing} />}
      {ci && (
        <div className="mt-3 flex flex-wrap items-center gap-2 border border-[var(--color-charcoal)] p-2.5 text-xs">
          <strong>GitHub Actions · Checkout Pricing</strong>
          <span className="case-label capitalize">{ciLabel && (CI_LABEL[ciLabel] ?? ciLabel)}</span>
          <code title={ci.headSha}>{ci.headSha.slice(0, 8)}</code>
          {ci.runUrl && (
            <a className="inline-flex items-center gap-1 underline" href={ci.runUrl} target="_blank" rel="noopener noreferrer">
              Lihat hasil <ExternalLink size={12} aria-hidden="true" />
            </a>
          )}
        </div>
      )}
      {ci === null && <p className="mt-3 text-xs">Hasil CI Checkout Pricing untuk commit ini belum bisa diverifikasi.</p>}
      {pr && (
        <div
          className={`mt-3 border border-[var(--color-charcoal)] p-2.5 text-xs ${pr.warning ? "bg-[var(--color-dusty-rose)]" : "bg-[var(--color-paper)]"}`}
        >
          <a
            href={pr.prUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-semibold underline"
          >
            PR #{pr.prNumber} <ExternalLink size={12} aria-hidden="true" />
          </a>
          <span className="ml-2">
            {pr.merged
              ? "Sudah di-merge"
              : pr.draft
                ? "Draf"
                : pr.state === "closed"
                  ? "Ditutup"
                  : "Terbuka"}
          </span>
          {pr.warning && <p className="mt-2 wrap-anywhere">{recoveryMessage(pr.warning)}</p>}
        </div>
      )}
    </>
  );
}

export function ResolvePanel({
  incident,
  userRole,
  onRecoveryChecked,
  onResolved,
  onReload,
}: ResolvePanelProps) {
  const [saveAsRunbook, setSaveAsRunbook] = useState(true);
  const [runbookTitle, setRunbookTitle] = useState("");
  const [preventionNotes, setPreventionNotes] = useState("");
  const [confirmedEvidence, setConfirmedEvidence] = useState<string | null>(null);
  const [isChecking, setIsChecking] = useState(false);
  const [isResolving, setIsResolving] = useState(false);
  const [checkError, setCheckError] = useState<string | null>(null);
  const [resolveError, setResolveError] = useState<string | null>(null);

  const recovery = incident.recoveryCheck;
  const [overrideReason, setOverrideReason] = useState("");
  const approval = incident.approvalRequests.find((item) => item.status === "EXECUTED");
  const readiness = recoveryReadiness(recovery, approval, incident.stackTrace);
  const ready = readiness === "Ready to Resolve";
  const evidenceKey = recovery?.checkedAt ?? "unchecked";
  const confirmedUnverified = confirmedEvidence === evidenceKey;
  const canResolve = ready || (confirmedUnverified && Boolean(overrideReason.trim()));
  const busy = isChecking || isResolving;
  const isTechLead = userRole === "TECH_LEAD";

  const handleRecoveryCheck = async () => {
    if (busy) return;
    setIsChecking(true);
    setCheckError(null);
    setConfirmedEvidence(null);
    setOverrideReason("");
    setResolveError(null);

    try {
      const response = await api.api
        .incidents({ id: incident.id })
        ["verify-recovery"].post(undefined, { headers: getAuthHeaders() });

      if (response.error || !response.data) {
        setCheckError(extractApiError(response.error, "Pemeriksaan pemulihan gagal."));
        if (response.status === 409) onReload();
        return;
      }
      onRecoveryChecked(response.data.recoveryCheck);
    } catch {
      setCheckError("Gagal menghubungi server. Coba cek pemulihan lagi.");
    } finally {
      setIsChecking(false);
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!isTechLead || busy || !canResolve) return;

    const trimmedTitle = runbookTitle.trim();
    if (saveAsRunbook && trimmedTitle.length > 0 && trimmedTitle.length < 3) {
      setResolveError("Isi judul runbook minimal 3 karakter atau biarkan kosong.");
      return;
    }

    setIsResolving(true);
    setResolveError(null);

    try {
      const response = await api.api.incidents({ id: incident.id }).resolve.post(
        {
          saveAsRunbook,
          ...(saveAsRunbook && trimmedTitle ? { runbookTitle: trimmedTitle } : {}),
          ...(preventionNotes.trim() ? { preventionNotes: preventionNotes.trim() } : {}),
          ...(!ready && confirmedUnverified ? { confirmUnverified: true, overrideReason: overrideReason.trim() } : {}),
        },
        { headers: getAuthHeaders() },
      );

      if (response.error || !response.data) {
        setResolveError(extractApiError(response.error, "Insiden gagal ditutup."));
        if (response.status === 409) onReload();
        return;
      }

      onResolved({
        runbookTitle: response.data.runbook?.title ?? null,
        serviceRestoredToOperational: response.data.serviceRestoredToOperational,
        remainingActiveIncidents: response.data.remainingActiveIncidents,
        confirmedUnverified: response.data.confirmedUnverified,
      });
    } catch {
      setResolveError("Server tidak dapat dihubungi untuk menutup insiden.");
    } finally {
      setIsResolving(false);
    }
  };

  return (
    <div className="grid min-w-0 gap-4">
      <section aria-labelledby="recovery-heading" className="case-surface">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-charcoal)] pb-3">
          <h2 id="recovery-heading" className="case-section-title flex items-center gap-2">
            <Activity size={16} aria-hidden="true" />
            Verifikasi pemulihan
          </h2>
          {!recovery && <span className="case-label">Belum diperiksa</span>}
        </div>

        {recovery ? (
          <RecoveryDetails recovery={recovery} />
        ) : (
          <p className="mt-3 text-sm">
            {incident.hasManagedIntegrations
              ? "Cek respons sandbox sebelum menutup insiden."
              : "Pemeriksaan otomatis belum terhubung. Pastikan layanan sudah pulih sebelum menutup insiden secara manual."}
          </p>
        )}

        {recovery && needsPricingProbe(approval, incident.stackTrace) && !recovery.functionalPricing && (
          <p className="mt-3 text-xs">Periksa kembali perhitungan harga pada layanan yang sedang berjalan.</p>
        )}
        {requiresPricingCheck(approval) && recovery && recovery.pricingCheck === undefined && (
          <p className="mt-3 text-xs">Jalankan pemeriksaan ulang untuk memverifikasi CI Checkout Pricing.</p>
        )}
        {recovery && !ready && (
          <p className="mt-3 border border-[var(--color-charcoal)] bg-[var(--color-paper)] p-2.5 text-xs">
            <strong>{readinessLabels[readiness]}</strong>
            {readiness === "Waiting for Merge" && " · Periksa kembali pemulihan setelah PR di-merge."}
          </p>
        )}
        {checkError && (
          <p
            role="alert"
            className="mt-3 flex items-start gap-2 border border-[var(--color-charcoal)] bg-[var(--color-dusty-rose)] p-2.5 text-xs"
          >
            <AlertCircle size={14} className="shrink-0" aria-hidden="true" />
            <span className="wrap-anywhere">{checkError}</span>
          </p>
        )}
        <button
          type="button"
          onClick={handleRecoveryCheck}
          disabled={busy || !incident.hasManagedIntegrations}
          className={
            "mt-3 inline-flex min-h-10 cursor-pointer items-center gap-2 border " +
            "border-[var(--color-charcoal)] bg-[var(--color-paper)] px-3 text-xs " +
            "font-semibold disabled:cursor-wait disabled:opacity-65"
          }
        >
          {isChecking ? (
            <Loader2 size={14} className="animate-spin" aria-hidden="true" />
          ) : (
            <Activity size={14} aria-hidden="true" />
          )}
          {isChecking ? "Memeriksa pemulihan…" : "Periksa pemulihan"}
        </button>
      </section>

      {isTechLead && (
        <section aria-labelledby="resolve-heading" className="case-surface">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-charcoal)] pb-3">
            <h2 id="resolve-heading" className="case-section-title flex items-center gap-2">
              <CheckCircle2 size={16} aria-hidden="true" /> Tutup Insiden
            </h2>
            <span
              className={`border border-[var(--color-charcoal)] px-2 py-1 font-mono text-[10px] font-bold ${ready ? "bg-[var(--color-sage)]" : "bg-[var(--color-dusty-rose)]"}`}
            >
              {ready ? readinessLabels[readiness] : "Butuh konfirmasi"}
            </span>
          </div>

          {resolveError && (
            <p
              role="alert"
              className="mt-3 border border-[var(--color-charcoal)] bg-[var(--color-dusty-rose)] p-2.5 text-xs wrap-anywhere"
            >
              {resolveError}
            </p>
          )}

          <form onSubmit={handleSubmit} className="mt-3 grid min-w-0 gap-3" noValidate>
            {!ready && (
              <label className="flex min-w-0 items-start gap-2 border border-[var(--color-charcoal)] bg-[var(--color-paper)] p-3 text-xs leading-relaxed">
                <input
                  type="checkbox"
                  checked={confirmedUnverified}
                  disabled={busy}
                  onChange={(event) =>
                    setConfirmedEvidence(event.target.checked ? evidenceKey : null)
                  }
                  className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--color-charcoal)]"
                />
                <span>
                  Tetap tutup insiden meski pemulihan belum terverifikasi atau Draft PR masih terbuka.
                </span>
              </label>
            )}

            {!ready && (
              <label className="grid min-w-0 gap-1 text-xs font-semibold">
                Alasan penutupan manual (wajib)
                <textarea
                  required
                  value={overrideReason}
                  maxLength={1000}
                  rows={3}
                  disabled={busy}
                  placeholder="Jelaskan mengapa insiden ini aman untuk ditutup."
                  onChange={(event) => setOverrideReason(event.target.value)}
                  className="w-full min-w-0 resize-y border border-[var(--color-charcoal)] bg-[var(--color-paper)] p-2.5 text-sm font-normal"
                />
              </label>
            )}

            <label className="flex min-w-0 items-center gap-2 text-xs font-semibold">
              <input
                type="checkbox"
                checked={saveAsRunbook}
                disabled={busy}
                onChange={(event) => setSaveAsRunbook(event.target.checked)}
                className="h-4 w-4 shrink-0 accent-[var(--color-charcoal)]"
              />
              <BookOpen size={14} className="shrink-0" aria-hidden="true" /> Simpan sebagai runbook
            </label>
            {saveAsRunbook && (
              <label className="grid min-w-0 gap-1 text-xs font-semibold">
                Judul runbook (opsional)
                <input
                  type="text"
                  value={runbookTitle}
                  maxLength={180}
                  disabled={busy}
                  onChange={(event) => setRunbookTitle(event.target.value)}
                  placeholder={`Penanganan ${incident.code}`}
                  className="h-10 w-full min-w-0 border border-[var(--color-charcoal)] bg-[var(--color-paper)] px-3 text-xs font-normal"
                />
              </label>
            )}
            <label className="grid min-w-0 gap-1 text-xs font-semibold">
              Catatan pencegahan (opsional)
              <textarea
                value={preventionNotes}
                maxLength={2000}
                rows={4}
                disabled={busy}
                onChange={(event) => setPreventionNotes(event.target.value)}
                className="w-full min-w-0 max-w-full resize-y border border-[var(--color-charcoal)] bg-[var(--color-paper)] p-2.5 text-sm font-normal"
              />
            </label>
            <button
              type="submit"
              disabled={busy || !canResolve}
              className={
                "inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 " +
                "border border-[var(--color-charcoal)] bg-[var(--color-charcoal)] px-4 " +
                "font-mono text-[11px] font-bold uppercase text-[var(--color-paper)] " +
                "disabled:cursor-not-allowed disabled:opacity-60"
              }
            >
              {isResolving ? (
                <Loader2 size={14} className="animate-spin" aria-hidden="true" />
              ) : (
                <CheckCircle2 size={14} aria-hidden="true" />
              )}
              {isResolving ? "Menutup…" : ready ? "Tutup insiden" : "Tutup secara manual"}
            </button>
          </form>
        </section>
      )}
    </div>
  );
}
