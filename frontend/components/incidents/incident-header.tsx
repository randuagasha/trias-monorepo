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
GitCommitHorizontal,
Loader2,
Mail,
Server,X
} from "lucide-react";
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
type SlaState,
} from "@/lib/incident-ui";
import type { IncidentDetail,LiveEscalationOverride } from "./types";

interface IncidentHeaderProps {
  incident: IncidentDetail;
  liveEscalation: LiveEscalationOverride | null;
  onReload: () => void;
}

interface EscalationFeedback {
  tone: "success" | "info" | "error";
  message: string;
}

export function IncidentHeader({
  incident,
  liveEscalation,
  onReload,
}: IncidentHeaderProps) {
  const isSlaTerminal =
    incident.status === "MITIGATED" || incident.status === "RESOLVED";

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
    if (liveEscalation) {
      return liveEscalation;
    }
    return null;
  }, [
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
        message: "The escalation reason must be at least 3 characters.",
      });
      return;
    }

    setIsEscalating(true);
    setFeedback(null);

    try {
      const response = await api.api.incidents({ id: incident.id }).escalate.post(
        { reason: trimmed },
        { headers: getAuthHeaders() },
      );

      if (response.status === 409) {
        setEscalateFormOpen(false);
        setFeedback({
          tone: "info",
          message: extractApiError(
            response.error,
            "This incident was already escalated. Refreshing details…",
          ),
        });
        onReload();
        return;
      }

      if (response.error || !response.data?.item) {
        setFeedback({
          tone: "error",
          message: extractApiError(
            response.error,
            "Could not escalate the incident.",
          ),
        });
        return;
      }

      const emailInfo = response.data.alertEmail;
      const emailDetail = emailInfo?.sent
        ? "Alert email sent to the Tech Lead."
        : emailInfo?.error
          ? `Escalation recorded. Alert email failed: ${emailInfo.error}`
          : "Escalation recorded.";

      setEscalateFormOpen(false);
      setEscalationReason("");
      setFeedback({
        tone: "success",
        message: `The incident was escalated to the Tech Lead. ${emailDetail}`,
      });
      onReload();
    } catch {
      setFeedback({
        tone: "error",
        message: "Could not reach the server to escalate the incident.",
      });
    } finally {
      setIsEscalating(false);
    }
  };

  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/incidents"
          className="inline-flex min-h-9 items-center gap-1.5 rounded-none border border-[var(--color-charcoal)] bg-[var(--color-white)] px-3 font-mono text-[10px] font-bold uppercase tracking-[0.1em] text-[var(--color-charcoal)] no-underline transition-colors duration-120 ease-out hover:bg-[var(--color-sage)] motion-reduce:transition-none"
        >
          <ArrowLeft size={13} strokeWidth={2.2} aria-hidden="true" />
          <span>Back to Incident Inbox</span>
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          <div
            className={`inline-flex items-center gap-2 rounded-none border border-[var(--color-charcoal)] px-3 py-1.5 font-mono text-[11px] font-bold uppercase tracking-[0.08em] ${SLA_BADGE_CLASS[liveSla.state]}`}
            aria-live="off"
          >
            <Clock size={13} strokeWidth={2.2} aria-hidden="true" />
            <span>{SLA_STATE_LABEL[liveSla.state]}</span>
            <span className="border-l border-[var(--color-charcoal)] pl-2">
              {liveSla.state === "MET"
                ? `TARGET ${incident.sla.targetMinutes}M TARGET MET`
                : formatRemainingDuration(liveSla.remainingSeconds)}
            </span>
          </div>

          {canEscalateManually && (
            <button
              type="button"
              onClick={() => {
                setEscalateFormOpen((prev) => !prev);
                setFeedback(null);
              }}
              className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-none border border-[var(--color-charcoal)] bg-[var(--color-dusty-rose)] px-3 font-mono text-[10px] font-bold uppercase tracking-[0.08em] transition-colors duration-120 ease-out motion-reduce:transition-none"
            >
              <BellRing size={13} strokeWidth={2.2} aria-hidden="true" />
              <span>Escalate to Tech Lead</span>
            </button>
          )}
        </div>
      </div>

      {effectiveEscalation && (
        <div
          role="alert"
          className="rounded-none border border-[var(--color-charcoal)] bg-[var(--color-dusty-rose)] p-4"
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="flex items-center gap-2 font-mono text-xs font-extrabold uppercase tracking-[0.1em]">
              <AlertTriangle size={16} strokeWidth={2.4} aria-hidden="true" />
              <span>
                ACTIVE ESCALATION //{" "}
                {effectiveEscalation.escalationSource
                  ? ESCALATION_SOURCE_LABEL[effectiveEscalation.escalationSource]
                  : "ESCALATION"}
              </span>
            </div>
            <span className="font-mono text-[10px] font-bold uppercase">
              {formatTimestamp(effectiveEscalation.escalatedAt)}
            </span>
          </div>
          {effectiveEscalation.escalationReason && (
            <p className="mt-2 mb-0 text-xs font-semibold leading-relaxed">
              {effectiveEscalation.escalationReason}
            </p>
          )}
          {effectiveEscalation.alertEmailSent !== undefined && (
            <div className="mt-2 inline-flex items-center gap-1.5 border border-[var(--color-charcoal)] bg-[var(--color-paper)] px-2 py-1 font-mono text-[10px] font-semibold">
              <Mail size={11} aria-hidden="true" />
              <span>
                {effectiveEscalation.alertEmailSent
                  ? "Alert email sent to the Tech Lead."
                  : `Alert email pending: ${effectiveEscalation.alertEmailError ?? "unknown error"}`}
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
              Manual escalation
            </span>
            <button
              type="button"
              onClick={() => setEscalateFormOpen(false)}
              aria-label="Close escalation form"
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
              placeholder="Explain why this incident needs escalation."
              aria-label="Escalation reason"
              className="h-10 min-w-0 flex-1 rounded-none border border-[var(--color-charcoal)] bg-[var(--color-paper)] px-3 text-xs font-medium outline-none focus:bg-[var(--color-white)]"
            />
            <button
              type="submit"
              disabled={isEscalating}
              className="inline-flex min-h-10 cursor-pointer items-center justify-center gap-1.5 rounded-none border border-[var(--color-charcoal)] bg-[var(--color-charcoal)] px-4 font-mono text-[10px] font-bold uppercase tracking-[0.1em] text-[var(--color-paper)] disabled:cursor-wait disabled:opacity-65"
            >
              {isEscalating ? (
                <Loader2 size={13} className="animate-spin" aria-hidden="true" />
              ) : (
                <BellRing size={13} aria-hidden="true" />
              )}
              <span>{isEscalating ? "Sending…" : "Escalate incident"}</span>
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
            aria-label="Dismiss message"
            className="grid h-6 w-6 cursor-pointer place-items-center rounded-none border border-[var(--color-charcoal)] bg-[var(--color-paper)]"
          >
            <X size={12} />
          </button>
        </div>
      )}

      <div className="rounded-none border border-[var(--color-charcoal)] bg-[var(--color-white)] p-5 sm:p-6">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <span className="border border-[var(--color-charcoal)] bg-[var(--color-charcoal)] px-2.5 py-1 font-mono text-xs font-extrabold tracking-[0.08em] text-[var(--color-paper)]">
            {incident.code}
          </span>
          <span
            className={`rounded-none border border-[var(--color-charcoal)] px-2 py-1 font-mono text-[10px] font-bold uppercase ${SEVERITY_BADGE_CLASS[incident.severity]}`}
          >
            {incident.severity}
          </span>
          <span
            className={`rounded-none border border-[var(--color-charcoal)] px-2 py-1 font-mono text-[10px] font-bold uppercase ${STATUS_BADGE_CLASS[incident.status]}`}
          >
            {incident.status}
          </span>
          <span className="rounded-none border border-[var(--color-charcoal)] bg-[var(--color-paper)] px-2 py-1 font-mono text-[10px] font-bold uppercase">
            SOURCE: {incident.source}
          </span>
        </div>

        <h1 className="m-0 font-sans text-2xl sm:text-3xl font-[850] leading-[1.1] tracking-[-0.03em] wrap-anywhere">
          {incident.title}
        </h1>


        <div className="mt-3 grid grid-cols-2 gap-2.5 border-t border-[var(--color-charcoal)] pt-3 sm:grid-cols-3 lg:grid-cols-5">
          <div className="rounded-none border border-[var(--color-charcoal)] bg-[var(--color-paper)] p-2.5">
            <span className="block font-mono text-[9px] font-bold uppercase tracking-[0.1em] text-[var(--color-muted-on-light)]">
              Affected service
            </span>
            <strong className="mt-1 flex items-center gap-1.5 font-mono text-xs font-bold">
              <Server size={12} aria-hidden="true" />
              <span className="truncate">
                {incident.service ? incident.service.name : "Unmapped"}
              </span>
            </strong>
            {incident.service && (
              <span className="mt-0.5 block truncate font-mono text-[10px] text-[var(--color-muted-on-light)]">
                {incident.service.endpointPath}
              </span>
            )}
          </div>

          <div className="rounded-none border border-[var(--color-charcoal)] bg-[var(--color-paper)] p-2.5">
            <span className="block font-mono text-[9px] font-bold uppercase tracking-[0.1em] text-[var(--color-muted-on-light)]">
              Affected Requests
            </span>
            <strong className="mt-1 block font-mono text-sm font-extrabold">
              {incident.affectedRequests}
            </strong>
            <span className="mt-0.5 block font-mono text-[10px] text-[var(--color-muted-on-light)]">
              Recorded failed requests
            </span>
          </div>

          <div className="rounded-none border border-[var(--color-charcoal)] bg-[var(--color-paper)] p-2.5">
            <span className="block font-mono text-[9px] font-bold uppercase tracking-[0.1em] text-[var(--color-muted-on-light)]">
              Correlated commit
            </span>
            <strong className="mt-1 flex items-center gap-1 font-mono text-xs font-bold">
              <GitCommitHorizontal size={13} className="shrink-0" aria-hidden="true" />
              <span className="min-w-0 wrap-anywhere">{incident.commitSha ?? "—"}</span>
            </strong>
            <span className="mt-0.5 block font-mono text-[10px] text-[var(--color-muted-on-light)]">
              Sandbox repository
            </span>
          </div>

          <div className="rounded-none border border-[var(--color-charcoal)] bg-[var(--color-paper)] p-2.5">
            <span className="block font-mono text-[9px] font-bold uppercase tracking-[0.1em] text-[var(--color-muted-on-light)]">
              AI Confidence
            </span>
            <strong className="mt-1 block font-mono text-sm font-extrabold">
              {incident.confidence !== null ? `${incident.confidence}%` : "—"}
            </strong>
            <span className="mt-0.5 block font-mono text-[10px] text-[var(--color-muted-on-light)]">
              Confidence in the diagnosis
            </span>
          </div>

          <div className="rounded-none border border-[var(--color-charcoal)] bg-[var(--color-paper)] p-2.5">
            <span className="block font-mono text-[9px] font-bold uppercase tracking-[0.1em] text-[var(--color-muted-on-light)]">
              SLA target ({incident.severity})
            </span>
            <strong className="mt-1 block font-mono text-xs font-bold">
              {incident.sla.targetMinutes} minutes
            </strong>
            <span className="mt-0.5 block font-mono text-[10px] text-[var(--color-muted-on-light)]">
              Reported {formatTimestamp(incident.createdAt)}
            </span>
          </div>
        </div>

      </div>
    </section>
  );
}
