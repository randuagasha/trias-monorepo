"use client";

import { useEffect, useRef, useState } from "react";
import {
AlertCircle,
CheckCircle2,
Cpu,
Eye,
Loader2,
Play,
RotateCcw,
XCircle,
} from "lucide-react";
import { getAuthToken } from "@/lib/auth";
import type {
AgentStepStatus,
IncidentDetail,
InvestigationSseEvent,
LiveEscalationOverride,
} from "./types";

interface TraceRow {
  stepOrder: number;
  toolName: string;
  access: "read" | "write";
  status: AgentStepStatus;
  durationMs: number | null;
  outputSummary: string;
}

interface LiveAgentTraceProps {
  incident: IncidentDetail;
  onLiveEscalation: (escalation: LiveEscalationOverride) => void;
  onInvestigationStart?: () => void;
  onInvestigationError?: () => void;
  onInvestigationReady: () => void;
}

const STEP_STATUS_STYLE: Record<AgentStepStatus, string> = {
  RUNNING: "bg-[var(--color-powder-blue)] text-[var(--color-charcoal)]",
  COMPLETE: "bg-[var(--color-sage)] text-[var(--color-charcoal)]",
  REVIEW: "bg-[var(--color-sage)] text-[var(--color-charcoal)]",
  FAILED: "bg-[var(--color-dusty-rose)] text-[var(--color-charcoal)]",
};

const API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000"
).replace(/\/+$/, "");

function parseSseFrame(rawFrame: string): InvestigationSseEvent | null {
  const lines = rawFrame.split("\n");
  let eventType = "";
  const dataLines: string[] = [];

  for (const line of lines) {
    if (line.startsWith("event:")) {
      eventType = line.slice("event:".length).trim();
    } else if (line.startsWith("data:")) {
      dataLines.push(line.slice("data:".length).trimStart());
    }
  }

  if (dataLines.length === 0) {
    return null;
  }

  try {
    const parsed = JSON.parse(dataLines.join("\n")) as InvestigationSseEvent;
    if (!parsed || typeof parsed !== "object") {
      return null;
    }
    if (!parsed.type && eventType) {
      return { ...(parsed as Record<string, unknown>), type: eventType } as InvestigationSseEvent;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function LiveAgentTrace({
  incident,
  onLiveEscalation,
  onInvestigationStart,
  onInvestigationError,
  onInvestigationReady,
}: LiveAgentTraceProps) {
  const [isStreaming, setIsStreaming] = useState(false);
  const [liveSteps, setLiveSteps] = useState<TraceRow[] | null>(null);
  const [streamError, setStreamError] = useState<string | null>(null);
  const [streamSummary, setStreamSummary] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const canStartInvestigation =
    incident.status === "OPEN" || incident.status === "REJECTED";

  const persistedRows: TraceRow[] = incident.agentSteps
    .slice()
    .sort((a, b) => a.stepOrder - b.stepOrder)
    .map((step) => ({
      stepOrder: step.stepOrder,
      toolName: step.toolName,
      access: step.access,
      status: step.status,
      durationMs: step.durationMs,
      outputSummary: step.outputSummary,
    }));

  const displayedRows = liveSteps ?? persistedRows;

  const upsertLiveStep = (next: TraceRow) => {
    setLiveSteps((prev) => {
      const current = prev ?? [];
      const index = current.findIndex((row) => row.stepOrder === next.stepOrder);
      if (index === -1) {
        return [...current, next].sort((a, b) => a.stepOrder - b.stepOrder);
      }
      const copy = [...current];
      copy[index] = next;
      return copy;
    });
  };

  const handleStartInvestigation = async () => {
    if (isStreaming) return;

    const token = getAuthToken();
    if (!token) {
      setStreamError("Your session is missing. Sign in again.");
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setIsStreaming(true);
    setStreamError(null);
    setStreamSummary(null);
    setLiveSteps([]);

    let receivedTerminalEvent = false;
    const reportInvestigationError = (message: string) => {
      if (receivedTerminalEvent) return;
      receivedTerminalEvent = true;
      setStreamError(message);
      onInvestigationError?.();
    };

    try {
      const response = await fetch(
        `${API_BASE_URL}/api/incidents/${encodeURIComponent(incident.id)}/investigate`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: "text/event-stream",
          },
          signal: controller.signal,
        },
      );

      if (!response.ok) {
        let message = `Could not start the investigation (HTTP ${response.status}).`;
        try {
          const payload = (await response.json()) as { error?: string };
          if (payload.error) {
            message = payload.error;
          }
        } catch {
          // Keep the HTTP status fallback for non-JSON responses.
        }
        setLiveSteps(null);
        reportInvestigationError(message);
        return;
      }

      if (!response.body) {
        reportInvestigationError("The server did not return a readable event stream.");
        return;
      }

      const reader = response.body.getReader();
      onInvestigationStart?.();
      const decoder = new TextDecoder("utf-8");
      let buffer = "";

      const processEvent = (event: InvestigationSseEvent) => {
        switch (event.type) {
          case "step_started":
            upsertLiveStep({
              stepOrder: event.stepOrder,
              toolName: event.toolName,
              access: "read",
              status: "RUNNING",
              durationMs: null,
              outputSummary: event.message,
            });
            break;

          case "step_completed":
            upsertLiveStep({
              stepOrder: event.stepOrder,
              toolName: event.toolName,
              access: "read",
              status: event.status,
              durationMs: event.durationMs,
              outputSummary: event.outputSummary,
            });
            break;

          case "step_failed":
            upsertLiveStep({
              stepOrder: event.stepOrder,
              toolName: event.toolName,
              access: "read",
              status: "FAILED",
              durationMs: event.durationMs,
              outputSummary: event.error,
            });
            break;

          case "incident_escalated":
            onLiveEscalation({
              escalatedAt: event.escalatedAt,
              escalationSource: event.escalationSource,
              escalationReason: event.escalationReason,
              alertEmailSent: event.alertEmailSent,
              alertEmailError: event.alertEmailError,
            });
            break;

          case "investigation_ready":
            receivedTerminalEvent = true;
            setStreamSummary(
              `Investigation complete (${event.severity}, confidence ${event.confidence}%, model ${event.modelUsed}). The approval package is ready to review.`,
            );
            onInvestigationReady();
            break;

          case "error":
            reportInvestigationError(event.message);
            break;
        }
      };

      while (true) {
        const { value, done } = await reader.read();
        if (done) {
          break;
        }

        buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, "\n");
        let delimiterIndex = buffer.indexOf("\n\n");
        while (delimiterIndex !== -1) {
          const rawFrame = buffer.slice(0, delimiterIndex).trim();
          buffer = buffer.slice(delimiterIndex + 2);
          if (rawFrame) {
            const parsed = parseSseFrame(rawFrame);
            if (parsed) {
              processEvent(parsed);
            }
          }
          delimiterIndex = buffer.indexOf("\n\n");
        }
      }

      const trailing = (buffer + decoder.decode()).replace(/\r\n/g, "\n").trim();
      if (trailing) {
        const parsed = parseSseFrame(trailing);
        if (parsed) {
          processEvent(parsed);
        }
      }

      reportInvestigationError("The event stream ended before the investigation finished.");
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        return;
      }
      reportInvestigationError(
        err instanceof Error
          ? err.message
          : "The event stream ended before the investigation finished.",
      );
    } finally {
      setIsStreaming(false);
    }
  };

  return (
    <section className="rounded-none border border-[var(--color-charcoal)] bg-[var(--color-white)]">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--color-charcoal)] bg-[var(--color-charcoal)] px-4 py-3 text-[var(--color-paper)] sm:px-5">
        <div className="flex items-center gap-2.5">
          <Cpu size={16} strokeWidth={2} aria-hidden="true" />
          <div>
            <h2 className="m-0 font-mono text-xs font-extrabold uppercase tracking-[0.14em]">
              Live investigation
            </h2>
            <span className="font-mono text-[10px] text-[var(--color-soft-gray)]">
              Five investigation steps. External actions require approval.
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <span className="border border-[var(--color-paper)] px-2 py-1 font-mono text-[10px] font-bold uppercase">
            {isStreaming
              ? "LIVE"
              : `${displayedRows.length} / 5 STEPS`}
          </span>

          {(canStartInvestigation || isStreaming) && (
            <button
              type="button"
              disabled={isStreaming}
              onClick={handleStartInvestigation}
              className="inline-flex min-h-9 cursor-pointer items-center gap-2 rounded-none border border-[var(--color-paper)] bg-[var(--color-sage)] px-3.5 font-mono text-[10px] font-bold uppercase tracking-[0.1em] text-[var(--color-charcoal)] transition-colors duration-120 ease-out hover:bg-[var(--color-powder-blue)] disabled:cursor-wait disabled:opacity-70 motion-reduce:transition-none"
            >
              {isStreaming ? (
                <Loader2 size={13} className="animate-spin" aria-hidden="true" />
              ) : incident.status === "REJECTED" ? (
                <RotateCcw size={13} aria-hidden="true" />
              ) : (
                <Play size={13} aria-hidden="true" />
              )}
              <span>
                {isStreaming
                  ? "Investigating…"
                  : incident.status === "REJECTED"
                    ? "Investigate again"
                    : "Start investigation"}
              </span>
            </button>
          )}
        </div>
      </div>

      <div className="p-4 sm:p-5">
        {streamError && (
          <div
            role="alert"
            className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-none border border-[var(--color-charcoal)] bg-[var(--color-dusty-rose)] p-3 font-mono text-xs font-semibold"
          >
            <div className="flex items-center gap-2">
              <AlertCircle size={15} aria-hidden="true" />
              <span>{streamError}</span>
            </div>
            {canStartInvestigation && !isStreaming && (
              <button
                type="button"
                onClick={handleStartInvestigation}
                className="min-h-8 cursor-pointer rounded-none border border-[var(--color-charcoal)] bg-[var(--color-paper)] px-3 font-mono text-[10px] font-bold uppercase tracking-[0.08em]"
              >
                Retry
              </button>
            )}
          </div>
        )}

        {streamSummary && (
          <div
            role="status"
            className="mb-4 flex items-center gap-2 rounded-none border border-[var(--color-charcoal)] bg-[var(--color-sage)] p-3 font-mono text-xs font-semibold"
          >
            <CheckCircle2 size={15} aria-hidden="true" />
            <span>{streamSummary}</span>
          </div>
        )}

        {displayedRows.length === 0 ? (
          <div className="rounded-none border border-dashed border-[var(--color-charcoal)] bg-[var(--color-paper)] p-6 text-center">
            <p className="m-0 font-mono text-xs font-bold uppercase tracking-[0.1em]">
              {isStreaming
                ? "Connecting to the live investigation…"
                : "No investigation activity yet"}
            </p>
            <p className="mt-1.5 mb-0 text-xs text-[var(--color-muted-on-light)]">
              {canStartInvestigation
                ? "Start the investigation to collect evidence and prepare a diagnosis."
                : "Investigation steps appear here as they run."}
            </p>
          </div>
        ) : (
          <ol className="m-0 flex list-none flex-col gap-2.5 p-0">
            {displayedRows.map((step) => (
              <li
                key={`${step.stepOrder}-${step.toolName}`}
                className="grid grid-cols-1 gap-2 rounded-none border border-[var(--color-charcoal)] bg-[var(--color-paper)] p-3.5 md:grid-cols-[44px_210px_1fr_auto] md:items-start"
              >
                <div className="flex items-center gap-2 font-mono text-xs font-extrabold">
                  <span className="grid h-7 w-7 place-items-center border border-[var(--color-charcoal)] bg-[var(--color-white)]">
                    0{step.stepOrder}
                  </span>
                </div>

                <div className="min-w-0">
                  <code className="max-w-full wrap-anywhere block truncate font-mono text-xs font-bold text-[var(--color-charcoal)]">
                    {step.toolName}
                  </code>
                  <span className="mt-1 inline-block border border-[var(--color-charcoal)] bg-[var(--color-white)] px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-[0.08em]">
                    ACCESS: {step.access}
                  </span>
                </div>

                <p className="m-0 text-xs leading-relaxed text-[var(--color-charcoal)]">
                  {step.outputSummary}
                </p>

                <div className="flex flex-wrap items-center gap-2 md:justify-end">
                  {step.durationMs !== null && (
                    <span className="font-mono text-[10px] font-semibold text-[var(--color-muted-on-light)]">
                      {step.durationMs}ms
                    </span>
                  )}
                  <span
                    className={`inline-flex items-center gap-1 rounded-none border border-[var(--color-charcoal)] px-2 py-0.5 font-mono text-[10px] font-bold uppercase ${STEP_STATUS_STYLE[step.status]}`}
                  >
                    {step.status === "RUNNING" ? (
                      <Loader2 size={11} className="animate-spin" aria-hidden="true" />
                    ) : step.status === "FAILED" ? (
                      <XCircle size={11} aria-hidden="true" />
                    ) : step.status === "REVIEW" ? (
                      <Eye size={11} aria-hidden="true" />
                    ) : (
                      <CheckCircle2 size={11} aria-hidden="true" />
                    )}
                    <span>{step.status}</span>
                  </span>
                </div>
              </li>
            ))}
          </ol>
        )}
      </div>
    </section>
  );
}
