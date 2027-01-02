"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  BellRing,
  Check,
  Clock,
  Loader2,
  Mail,
  Server,
  X,
} from "lucide-react";
import { api } from "@/lib/api-client";
import { extractApiError, getAuthHeaders } from "@/lib/auth";
import {
  INCIDENT_STATUS_LABEL,
  SOURCE_LABEL,
  ESCALATION_SOURCE_LABEL,
  isEscalationActive,
  escalationMessage,
  SEVERITY_BADGE_CLASS,
  SLA_BADGE_CLASS,
  SLA_STATE_LABEL,
  STATUS_BADGE_CLASS,
  formatRemainingDuration,
  formatTimestamp,
  type SlaState,
} from "@/lib/incident-ui";
import type { IncidentDetail, LiveEscalationOverride } from "./types";

interface IncidentHeaderProps {
  children: React.ReactNode;
  incident: IncidentDetail;
  liveEscalation: LiveEscalationOverride | null;
  onReload: () => void;
}

interface EscalationFeedback {
  tone: "success" | "info" | "error";
  message: string;
}

export function IncidentHeader({ children, incident, liveEscalation, onReload }: IncidentHeaderProps) {
  const isSlaTerminal = incident.status === "MITIGATED" || incident.status === "RESOLVED";

  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [escalateFormOpen, setEscalateFormOpen] = useState(false);
  const [escalationReason, setEscalationReason] = useState("");
  const [isEscalating, setIsEscalating] = useState(false);
  const [feedback, setFeedback] = useState<EscalationFeedback | null>(null);

  useEffect(() => {
    if (isSlaTerminal) {
      return;
    }
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);

    return () => {
      window.clearInterval(timer);
    };
  }, [isSlaTerminal]);

  const liveSla = useMemo(() => {
    if (isSlaTerminal) {
      return {
        remainingSeconds: incident.sla.remainingSeconds,
        state: incident.sla.state,
      };
    }

    const deadlineMs = new Date(incident.sla.deadlineAt).getTime();
    if (Number.isNaN(deadlineMs)) {
      return {
        remainingSeconds: incident.sla.remainingSeconds,
        state: incident.sla.state,
      };
    }

    const remainingSeconds = Math.floor((deadlineMs - nowMs) / 1000);
    const targetSeconds = incident.sla.targetMinutes * 60;

    let state: SlaState = "ON_TRACK";
    if (remainingSeconds <= 0) {
      state = "BREACHED";
    } else if (remainingSeconds <= Math.floor(targetSeconds * 0.25)) {
      state = "AT_RISK";
    }

    return { remainingSeconds, state };
  }, [
    isSlaTerminal,
    incident.sla.deadlineAt,
    incident.sla.remainingSeconds,
    incident.sla.state,
    incident.sla.targetMinutes,
    nowMs,
  ]);

  const effectiveEscalation = useMemo(() => {
    if (incident.escalatedAt) {
      return {
        escalatedAt: incident.escalatedAt,
        escalationSource: incident.escalationSource,
        escalationReason: incident.escalationReason,
        alertEmailSent: liveEscalation?.alertEmailSent,
        alertEmailError: liveEscalation?.alertEmailError,
      };
    }
    if (liveEscalation && isEscalationActive(incident.status)) {
      return liveEscalation;
    }
    return null;
  }, [
    incident.status,
    incident.escalatedAt,
    incident.escalationSource,
    incident.escalationReason,
    liveEscalation,
  ]);

  const canEscalateManually =
    !effectiveEscalation &&
    (incident.status === "OPEN" || incident.status === "WAITING_APPROVAL");

  const handleEscalateSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isEscalating) return;

    const trimmed = escalationReason.trim();
    if (trimmed.length < 3) {
      setFeedback({
        tone: "error",
        message: "Masukkan alasan eskalasi, minimal 3 karakter.",
      });
      return;
    }

    setIsEscalating(true);
    setFeedback(null);

    try {
      const response = await api.api
        .incidents({ id: incident.id })
        .escalate.post({ reason: trimmed }, { headers: getAuthHeaders() });

      if (response.status === 409) {
        setEscalateFormOpen(false);
        setFeedback({
          tone: "info",
          message: extractApiError(
            response.error,
            "Insiden ini sudah diteruskan ke Tech Lead. Memuat ulang detail…",
          ),
        });
        onReload();
        return;
      }

      if (response.error || !response.data?.item) {
        setFeedback({
          tone: "error",
          message: extractApiError(response.error, "Gagal meneruskan insiden."),
        });
        return;
      }

      const emailInfo = response.data.alertEmail;
      const emailDetail = emailInfo?.sent
        ? "Email peringatan terkirim ke Tech Lead."
        : emailInfo?.error
          ? `Eskalasi dicatat. Email peringatan gagal dikirim karena ${emailInfo.error}`
          : "Eskalasi dicatat.";

      setEscalateFormOpen(false);
      setEscalationReason("");
      setFeedback({
        tone: "success",
        message: `Insiden diteruskan ke Tech Lead. ${emailDetail}`,
      });
      onReload();
    } catch {
      setFeedback({
        tone: "error",
        message: "Server tidak dapat dihubungi untuk meneruskan insiden.",
      });
    } finally {
      setIsEscalating(false);
    }
  };

  return (
    <section className="case-header">
      <div className="case-toolbar">
        <Link href="/incidents" className="case-back">
          <ArrowLeft size={13} strokeWidth={2.2} aria-hidden="true" />
          <span>Daftar Insiden</span>
        </Link>

        <div>
          {canEscalateManually && (
            <button
              type="button"
              onClick={() => {
                setEscalateFormOpen((prev) => !prev);
                setFeedback(null);
              }}
              className="case-button case-escalate"
              aria-expanded={escalateFormOpen}
            >
              <BellRing size={13} strokeWidth={2.2} aria-hidden="true" />
              <span>Eskalasi</span>
            </button>
          )}
        </div>
      </div>

      <header className="case-identity">
        <div className="case-title">
          <div className="case-label case-code">{incident.code}</div>
          <h1>{incident.title}</h1>
          <div className="case-markers">
            <span className={`case-marker ${SEVERITY_BADGE_CLASS[incident.severity]}`}>
              {incident.severity}
            </span>
            <span className={`case-marker ${STATUS_BADGE_CLASS[incident.status]}`}>
              {INCIDENT_STATUS_LABEL[incident.status]}
            </span>
            <span className="case-source">Sumber · {SOURCE_LABEL[incident.source]}</span>
          </div>
        </div>

        <div className={`case-clock ${SLA_BADGE_CLASS[liveSla.state]}`} aria-live="off">
          <span className="case-label">
            <Clock size={15} aria-hidden="true" /> {SLA_STATE_LABEL[liveSla.state]}
          </span>
          <strong>
            {liveSla.state === "MET"
              ? `${incident.sla.targetMinutes} menit`
              : formatRemainingDuration(liveSla.remainingSeconds)}
          </strong>
          <span>
            Target {incident.sla.targetMinutes} menit · {incident.severity}
          </span>
          <span>Tenggat {formatTimestamp(incident.sla.deadlineAt)}</span>
        </div>
      </header>

      {children}

      {effectiveEscalation && !isEscalationActive(incident.status) && (
        <details className="rounded-md border border-[var(--color-soft-gray)] p-4">
          <summary className="cursor-pointer font-semibold">Riwayat eskalasi · {formatTimestamp(effectiveEscalation.escalatedAt)}</summary>
          <p className="mt-2 wrap-anywhere">
            {effectiveEscalation.escalationReason
              ? escalationMessage(effectiveEscalation.escalationReason, true)
              : "Insiden ini pernah diteruskan ke Tech Lead."}
          </p>
        </details>
      )}
      {effectiveEscalation && isEscalationActive(incident.status) && (
        <div
          role="alert"
          className="rounded-none border border-[var(--color-charcoal)] bg-[var(--color-dusty-rose)] p-4"
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="flex items-center gap-2 font-mono text-xs font-extrabold uppercase tracking-[0.1em]">
              <AlertTriangle size={16} strokeWidth={2.4} aria-hidden="true" />
              <span>
                ESKALASI AKTIF ·{" "}
                {effectiveEscalation.escalationSource
                  ? ESCALATION_SOURCE_LABEL[effectiveEscalation.escalationSource]
                  : "ESKALASI"}
              </span>
            </div>
            <span className="font-mono text-[10px] font-bold uppercase">
              {formatTimestamp(effectiveEscalation.escalatedAt)}
            </span>
          </div>
          {effectiveEscalation.escalationReason && (
            <p className="mt-2 mb-0 text-xs font-semibold leading-relaxed">
              {escalationMessage(effectiveEscalation.escalationReason)}
            </p>
          )}
          {effectiveEscalation.alertEmailSent !== undefined && (
            <div
              className={
                "mt-2 inline-flex items-center gap-1.5 border " +
                "border-[var(--color-charcoal)] bg-[var(--color-paper)] px-2 py-1 " +
                "font-mono text-[10px] font-semibold"
              }
            >
              <Mail size={11} aria-hidden="true" />
              <span>
                {effectiveEscalation.alertEmailSent
                  ? "Email peringatan terkirim ke Tech Lead."
                  : `Email peringatan tertunda · ${effectiveEscalation.alertEmailError ?? "penyebab belum diketahui"}`}
              </span>
            </div>
          )}
        </div>
      )}

      {escalateFormOpen && canEscalateManually && (
        <form
          onSubmit={handleEscalateSubmit}
          className="rounded-none border border-[var(--color-charcoal)] bg-[var(--color-white)] p-4"
          noValidate
        >
          <div className="mb-2.5 flex items-center justify-between gap-2">
            <span className="font-mono text-[10px] font-bold uppercase tracking-[0.12em]">
              Teruskan ke Tech Lead
            </span>
            <button
              type="button"
              onClick={() => setEscalateFormOpen(false)}
              aria-label="Tutup formulir eskalasi"
              className="grid h-6 w-6 cursor-pointer place-items-center rounded-none border border-[var(--color-charcoal)] bg-[var(--color-paper)]"
            >
              <X size={12} />
            </button>
          </div>
          <div className="flex flex-col gap-2.5 sm:flex-row">
            <input
              type="text"
              value={escalationReason}
              onChange={(e) => setEscalationReason(e.target.value)}
              disabled={isEscalating}
              placeholder="Mengapa insiden ini perlu ditinjau Tech Lead?"
              aria-label="Alasan eskalasi"
              className={
                "h-10 min-w-0 flex-1 rounded-none border border-[var(--color-charcoal)] " +
                "bg-[var(--color-paper)] px-3 text-xs font-medium outline-none " +
                "focus:bg-[var(--color-white)]"
              }
            />
            <button
              type="submit"
              disabled={isEscalating}
              className={
                "inline-flex min-h-10 cursor-pointer items-center justify-center gap-1.5 " +
                "rounded-none border border-[var(--color-charcoal)] " +
                "bg-[var(--color-charcoal)] px-4 font-mono text-[10px] font-bold " +
                "uppercase tracking-[0.1em] text-[var(--color-paper)] " +
                "disabled:cursor-wait disabled:opacity-65"
              }
            >
              {isEscalating ? (
                <Loader2 size={13} className="animate-spin" aria-hidden="true" />
              ) : (
                <BellRing size={13} aria-hidden="true" />
              )}
              <span>{isEscalating ? "Mengirim…" : "Kirim ke Tech Lead"}</span>
            </button>
          </div>
        </form>
      )}

      {feedback && (
        <div
          role={feedback.tone === "error" ? "alert" : "status"}
          className={`flex items-center justify-between gap-3 rounded-none border border-[var(--color-charcoal)] px-3.5 py-2.5 font-mono text-[11px] font-semibold ${
            feedback.tone === "success"
              ? "bg-[var(--color-sage)]"
              : feedback.tone === "info"
                ? "bg-[var(--color-powder-blue)]"
                : "bg-[var(--color-dusty-rose)]"
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.tone === "success" ? (
              <Check size={14} strokeWidth={2.5} aria-hidden="true" />
            ) : (
              <AlertCircle size={14} aria-hidden="true" />
            )}
            <span>{feedback.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Tutup pesan"
            className="grid h-6 w-6 cursor-pointer place-items-center rounded-none border border-[var(--color-charcoal)] bg-[var(--color-paper)]"
          >
            <X size={12} />
          </button>
        </div>
      )}

      <dl className="case-context">
        <div className="case-impact">
          <dt>Permintaan terdampak</dt>
          <dd>{incident.affectedRequests ?? "Belum diketahui"}</dd>
        </div>
        <div className="case-service">
          <dt>Layanan terdampak</dt>
          <dd>
            <Server size={15} aria-hidden="true" />{" "}
            {incident.service?.name ?? "Belum dipetakan"}
          </dd>
          {incident.service && (
            <dd className="case-context-note">
              <code>{incident.service.endpointPath}</code>
              <Link href="/services">Buka daftar layanan</Link>
            </dd>
          )}
        </div>
        <div className="case-reported">
          <dt>Dilaporkan</dt>
          <dd>{formatTimestamp(incident.createdAt)}</dd>
        </div>
      </dl>
    </section>
  );
}
