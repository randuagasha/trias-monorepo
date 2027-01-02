"use client";

import { createPortal } from "react-dom";
import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Cpu,
  Eye,
  Loader2,
  Play,
  SkipForward,
  XCircle,
} from "lucide-react";
import { ExternalAgentPanel } from "./external-agent-panel";
import { getAuthHeaders, getAuthToken } from "@/lib/auth";
import { API_BASE_URL, api } from "@/lib/api-client";
import type { investigationOptions } from "@triase/backend/src/agent/model-options";
import { investigationMessage } from "@/lib/ui-messages";
import { STEP_LABEL, TOOL_LABEL, formatTimestamp } from "@/lib/incident-ui";
import type {
  AgentStepStatus,
  IncidentDetail,
  InvestigationSseEvent,
  LiveEscalationOverride,
} from "./types";

type InvestigationOptions = ReturnType<typeof investigationOptions>;

const effortLabels = {
  none: "Nonaktif",
  minimal: "Minimal",
  low: "Light",
  medium: "Medium",
  high: "High",
  xhigh: "Extra High",
  max: "Max",
} satisfies Record<InvestigationOptions["automatic"][number]["efforts"][number], string>;

interface TraceRow {
  stepOrder: number;
  toolName: string;
  access: "read" | "write";
  status: AgentStepStatus;
  durationMs: number | null;
  outputSummary: string;
  createdAt?: string | Date;
}

function wasSkipped(step: TraceRow) {
  return step.toolName === "fetch_github_diff" && step.outputSummary.startsWith("Langkah dilewati");
}

function stepLabel(step: TraceRow, pending: boolean) {
  if (wasSkipped(step)) return "Dilewati";
  if (step.toolName === "external_coding_agent" && pending) return "Menunggu";
  return STEP_LABEL[step.status];
}

interface LiveAgentTraceProps {
  controls: HTMLElement | null;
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
      return {
        ...(parsed as Record<string, unknown>),
        type: eventType,
      } as InvestigationSseEvent;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function LiveAgentTrace({
  controls,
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

  const canStartInvestigation = incident.status === "OPEN" || incident.status === "REJECTED";

  const external = incident.agentSteps.find((step) => step.toolName === "external_coding_agent");
  const pending = incident.status === "INVESTIGATING" && external?.status === "RUNNING";
  const [options, setOptions] = useState<InvestigationOptions | null>(null);
  const [optionsError, setOptionsError] = useState(false);
  const [attempt, retry] = useState(0);
  const [model, setModel] = useState("");
  const [effort, setEffort] = useState("");
  const models = options?.automatic ?? [];
  const alternatives = models.filter(({ key }) => key !== options?.defaultKey);
  const groups = Map.groupBy(alternatives, ({ label }) => label.split(" · ")[1]?.toUpperCase() ?? "Model lainnya");
  const pickedModel = models.find(({ key }) => key === (model || options?.defaultKey));
  const defaultLabel = options?.defaultLabel ?? "Model utama";

  useEffect(() => {
    if (!canStartInvestigation) return;
    let active = true;
    async function loadOptions() {
      try {
        const response = await api.api.incidents["investigation-options"].get({ headers: getAuthHeaders() });
        if (!active) return;
        if (response.error) setOptionsError(true);
        else setOptions(response.data);
      } catch {
        if (active) setOptionsError(true);
      }
    }
    void loadOptions();
    return () => { active = false; };
  }, [canStartInvestigation, attempt]);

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
      createdAt: step.createdAt,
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
    if (isStreaming || !canStartInvestigation) return;
    document.getElementById("case-timeline-title")?.focus();

    const token = getAuthToken();
    if (!token) {
      setStreamError("Sesi berakhir. Silakan masuk kembali.");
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
      const query = new URLSearchParams();
      if (pickedModel && (model || effort)) {
        query.set("model", pickedModel.key);
        if (effort) query.set("effort", effort);
      }
      const search = query.size > 0 ? "?" + query.toString() : "";
      const response = await fetch(
        `${API_BASE_URL}/api/incidents/${encodeURIComponent(incident.id)}/investigate${search}`,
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
        let message = `Gagal memulai investigasi (HTTP ${response.status}).`;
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
        reportInvestigationError("Server tidak mengirim data investigasi yang bisa dibaca.");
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

          case "external_task_ready":
            receivedTerminalEvent = true;
            setLiveSteps(null);
            onInvestigationReady();
            break;

          case "investigation_ready":
            receivedTerminalEvent = true;
            setStreamSummary(
              `Investigasi selesai (${event.severity}, tingkat keyakinan ${event.confidence}%, model ${event.modelUsed}). Tindakan siap ditinjau.`,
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

      reportInvestigationError("Koneksi terputus sebelum investigasi selesai.");
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        return;
      }
      reportInvestigationError(
        err instanceof Error
          ? err.message
          : "Koneksi terputus sebelum investigasi selesai.",
      );
    } finally {
      setIsStreaming(false);
    }
  };

  const buttons = (canStartInvestigation || isStreaming) && (
    <div className="investigation-controls">
      {!isStreaming && (
        <>
          {optionsError && (
            <div className="col-span-full text-sm" role="status">
              Daftar model gagal dimuat. Model utama tetap bisa dipakai.{" "}
              <button type="button" className="underline" onClick={() => {
                setOptionsError(false);
                retry((count) => count + 1);
              }}>Coba lagi</button>
            </div>
          )}
          <div className="investigation-field">
            <span id="investigation-model">Model AI</span>
            {alternatives.length ? (
              <select className="case-select" aria-labelledby="investigation-model" value={model}
                onChange={(event) => { setModel(event.target.value); setEffort(""); }}>
                <option value="">{defaultLabel} (bawaan)</option>
                {Array.from(groups, ([group, entries]) => (
                  <optgroup key={group} label={group}>
                    {entries.map(({ key, label }) => <option key={key} value={key}>{label}</option>)}
                  </optgroup>
                ))}
              </select>
            ) : (
              <strong><Cpu size={16} aria-hidden />{options || optionsError ? defaultLabel : "Memuat…"}</strong>
            )}
          </div>
          <div className="investigation-field">
            <span id="investigation-effort">Reasoning</span>
            {pickedModel?.efforts.length ? (
              <select className="case-select" aria-labelledby="investigation-effort" value={effort}
                onChange={(event) => setEffort(event.target.value)}>
                <option value="">Bawaan model</option>
                {pickedModel.efforts.map((level) => <option key={level} value={level}>{effortLabels[level]}</option>)}
              </select>
            ) : <strong>Bawaan model</strong>}
          </div>
        </>
      )}
      <button type="button" disabled={isStreaming} onClick={handleStartInvestigation}
        className="case-button case-button-primary">
        {isStreaming ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <Play size={16} aria-hidden />}
        {isStreaming ? "Menyelidiki…" : incident.status === "REJECTED" ? "Investigasi ulang" : "Mulai investigasi"}
      </button>
    </div>
  );

  return (
    <section className="case-timeline" aria-labelledby="case-timeline-title">
      <div className="case-timeline-header">
        <div className="flex items-center gap-2.5">
          <Cpu size={16} strokeWidth={2} aria-hidden="true" />
          <div>
            <h2 id="case-timeline-title" tabIndex={-1} className="case-section-title">
              Kronologi investigasi
            </h2>
            <span className="case-timeline-note">
              Lihat durasi dan hasil setiap langkah.
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <span className="case-label">
            {isStreaming ? "Live" : `${displayedRows.length} langkah`}
          </span>

          {controls ? createPortal(buttons, controls) : buttons}
        </div>
      </div>

      {pending && !isStreaming && (
        <ExternalAgentPanel key={external.id} incident={incident} task={external} onReload={onInvestigationReady} />
      )}
      {external?.status === "REVIEW" && incident.status === "WAITING_APPROVAL" && (
        <div role="status" className="flex flex-wrap items-center justify-between gap-2 bg-[var(--sage-sheet)] p-3 text-sm">
          <span>Hasil agen eksternal siap ditinjau Tech Lead.</span>
          <a href="#case-decision-title" className="font-semibold underline">Lihat draf</a>
        </div>
      )}
      {isStreaming && (
        <progress
          className="case-trace-progress"
          max={5}
          value={displayedRows.length}
          aria-label="Perkembangan investigasi"
        />
      )}
      <div className="case-timeline-body">
        {streamError && (
          <div
            role="alert"
            className={
              "mb-4 flex flex-wrap items-center justify-between gap-3 rounded-none " +
              "border border-[var(--color-charcoal)] bg-[var(--color-dusty-rose)] p-3 " +
              "font-mono text-xs font-semibold"
            }
          >
            <div className="flex items-center gap-2">
              <AlertCircle size={15} aria-hidden="true" />
              <span>{streamError}</span>
            </div>
            {canStartInvestigation && !isStreaming && (
              <button
                type="button"
                onClick={handleStartInvestigation}
                className={
                  "min-h-8 cursor-pointer rounded-none border " +
                  "border-[var(--color-charcoal)] bg-[var(--color-paper)] px-3 font-mono " +
                  "text-[10px] font-bold uppercase tracking-[0.08em]"
                }
              >
                Coba lagi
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
          <div className="case-trace-empty">
            <p className="m-0 font-mono text-xs font-bold uppercase tracking-[0.1em]">
              {isStreaming
                ? "Menghubungkan ke sesi investigasi…"
                : "Belum ada hasil investigasi"}
            </p>
            <p className="mt-1.5 mb-0 text-xs text-[var(--color-muted-on-light)]">
              {canStartInvestigation
                ? "Langkah investigasi akan muncul di sini setelah kamu memulainya."
                : "Hasil akan muncul di sini."}
            </p>
          </div>
        ) : (
          <ol className="case-trace-list">
            {displayedRows.map((step) => (
              <li
                key={`${step.stepOrder}-${step.toolName}`}
                className="case-trace-step"
                data-step-state={step.status}
              >
                <span className="case-step-number">
                  {String(step.stepOrder).padStart(2, "0")}
                </span>

                <div className="case-step-tool">
                  <code title={step.toolName}>{TOOL_LABEL[step.toolName] ?? step.toolName}</code>
                  <span className="case-label">{step.access === "read" ? "Hanya membaca data" : "Menulis data"}</span>
                  {step.createdAt && (
                    <time
                      className="case-step-time"
                      dateTime={new Date(step.createdAt).toJSON() ?? undefined}
                    >
                      {formatTimestamp(step.createdAt)}
                    </time>
                  )}
                </div>

                <p className="case-step-result">{investigationMessage(step.outputSummary)}</p>

                <div className="case-step-state">
                  {step.durationMs !== null && step.status !== "RUNNING" && (
                    <span className="font-mono text-[10px] font-semibold text-[var(--color-muted-on-light)]">
                      {step.durationMs < 1000 ? `${step.durationMs} ms` : `${Math.round(step.durationMs / 1000)} detik`}
                    </span>
                  )}
                  <span
                    className={`inline-flex items-center gap-1 case-marker ${STEP_STATUS_STYLE[step.status]}`}
                  >
                    {step.status === "RUNNING" ? (
                      <Loader2 size={11} className="animate-spin" aria-hidden="true" />
                    ) : step.status === "FAILED" ? (
                      <XCircle size={11} aria-hidden="true" />
                    ) : step.status === "REVIEW" ? (
                      <Eye size={11} aria-hidden="true" />
                    ) : (
                      wasSkipped(step)
                        ? <SkipForward size={11} aria-hidden="true" />
                        : <CheckCircle2 size={11} aria-hidden="true" />
                    )}
                    <span>{stepLabel(step, pending)}</span>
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
