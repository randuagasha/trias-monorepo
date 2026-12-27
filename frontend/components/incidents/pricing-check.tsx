"use client";

import { useEffect, useState } from "react";
import { ExternalLink, RefreshCw } from "lucide-react";
import { api } from "@/lib/api-client";
import { extractApiError, getAuthHeaders } from "@/lib/auth";
import { formatTimestamp } from "@/lib/incident-ui";
import type { PricingCheck } from "./types";

const POLL_INTERVAL_MS = 12_000;

function badgeColor(previous: boolean, conclusion?: string | null) {
  if (previous) return "bg-[var(--color-white)]";
  if (!conclusion) return "bg-[var(--color-powder-blue)]";
  if (conclusion === "success") return "bg-[var(--color-sage)]";
  return "bg-[var(--color-dusty-rose)]";
}

const labels: Record<string, string> = {
  waiting: "Waiting for workflow",
  queued: "Queued",
  pending: "Pending",
  requested: "Requested",
  in_progress: "Running",
  success: "Passed",
  failure: "Failed",
  timed_out: "Timed out",
  cancelled: "Cancelled",
  skipped: "Skipped",
  closed: "PR closed",
  action_required: "Action required",
};

export function PricingCheckPanel({ approvalId, prNumber, initial }: {
  approvalId: string;
  prNumber: number;
  initial?: PricingCheck;
}) {
  const [check, setCheck] = useState(initial);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    let controller: AbortController | undefined;
    let misses = 0;
    let retries = 0;

    function reportError(message: string, transient: boolean) {
      if (!transient || retries >= 2) {
        setError(message);
        return;
      }
      retries += 1;
      const delay = POLL_INTERVAL_MS * retries;
      setError(`${message} Retrying in ${delay / 1000}s.`);
      timer = setTimeout(poll, delay);
    }

    async function poll() {
      if (document.hidden) return;
      const request = new AbortController();
      controller = request;
      setBusy(true);
      try {
        const response = await api.api.approvals({ id: approvalId })["pricing-check"].get({
          headers: getAuthHeaders(),
          fetch: { signal: request.signal, cache: "no-store" },
        });
        if (request.signal.aborted) return;
        if (response.error) {
          reportError(
            extractApiError(response.error, "Could not refresh GitHub Actions."),
            response.status >= 500,
          );
          return;
        }
        const result = response.data.check;
        retries = 0;
        setCheck(result);
        setError("");
        misses = result.status === "waiting" ? misses + 1 : 0;
        if (misses >= 5) {
          setError("No run found for this commit. Check the workflow trigger or PR conflicts.");
          return;
        }
        if (result.status !== "completed" && result.status !== "closed") {
          timer = setTimeout(poll, POLL_INTERVAL_MS);
        }
      } catch {
        if (!request.signal.aborted) reportError("Could not reach the server.", true);
      } finally {
        if (!request.signal.aborted) setBusy(false);
      }
    }

    function onVisibilityChange() {
      clearTimeout(timer);
      controller?.abort();
      if (!document.hidden) void poll();
    }

    void poll();
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
      clearTimeout(timer);
      controller?.abort();
    };
  }, [approvalId, refresh]);

  const state = check?.conclusion ?? check?.status ?? "waiting";
  const passed = state === "success";
  const showPrevious = Boolean(check && (busy || error));
  const label = labels[state] ?? state.replaceAll("_", " ");

  return (
    <section className="mb-4 border border-[var(--color-charcoal)] bg-[var(--color-paper)] p-3 text-xs" aria-label="Checkout Pricing regression">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-mono font-bold uppercase tracking-wide">GitHub Actions · PR #{prNumber}</h3>
        <button type="button" disabled={busy} onClick={() => setRefresh((value) => value + 1)}
          className="inline-flex min-h-8 items-center gap-1.5 border border-[var(--color-charcoal)] bg-[var(--color-white)] px-2 font-semibold disabled:opacity-60">
          <RefreshCw size={13} aria-hidden="true" className={busy ? "animate-spin" : ""} />
          {busy ? "Checking…" : "Refresh"}
        </button>
      </div>
      <div aria-live="polite" className="mt-2 space-y-2">
        {error && <p className="font-semibold wrap-anywhere">{error}</p>}
        {(check || !error) && (
          <div className="flex flex-wrap items-center gap-2">
            <span className={`border border-[var(--color-charcoal)] px-2 py-1 font-mono font-bold uppercase ${badgeColor(showPrevious, check?.conclusion)}`}>
              {showPrevious && "Last result · "}{label}
            </span>
            <span>Checkout Pricing</span>
            {check && <code title={check.headSha}>{check.headSha.slice(0, 8)}</code>}
            {check?.durationSeconds != null && <span>{check.durationSeconds}s</span>}
          </div>
        )}
        {passed && !showPrevious && <p>Bug reproduced on the base commit. Regression tests and the sandbox suite passed on the patch.</p>}
      </div>
      {check && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--color-charcoal)]/30 pt-2">
          <span>Checked {formatTimestamp(check.checkedAt)}{check.attempt && ` · Attempt ${check.attempt}`}</span>
          {check.runUrl && (
            <a href={check.runUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-bold underline">
              View GitHub Actions <ExternalLink size={13} aria-hidden="true" />
            </a>
          )}
        </div>
      )}
    </section>
  );
}
