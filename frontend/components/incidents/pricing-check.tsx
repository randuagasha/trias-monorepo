"use client";

import { useEffect, useState } from "react";
import { ExternalLink, RefreshCw } from "lucide-react";
import { api } from "@/lib/api-client";
import { extractApiError, getAuthHeaders } from "@/lib/auth";
import { CI_LABEL, formatTimestamp } from "@/lib/incident-ui";
import type { PricingCheck } from "./types";

const POLL_INTERVAL_MS = 12_000;

function badgeColor(previous: boolean, conclusion?: string | null) {
  if (previous) return "bg-[var(--color-white)]";
  if (!conclusion) return "bg-[var(--color-powder-blue)]";
  if (conclusion === "success") return "bg-[var(--color-sage)]";
  return "bg-[var(--color-dusty-rose)]";
}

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
      setError(`${message} Mencoba lagi dalam ${delay / 1000} detik.`);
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
            extractApiError(response.error, "Hasil GitHub Actions gagal dimuat."),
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
          setError("Belum ada pengujian untuk commit ini. Periksa pemicu GitHub Actions atau konflik PR.");
          return;
        }
        if (result.status !== "completed" && result.status !== "closed") {
          timer = setTimeout(poll, POLL_INTERVAL_MS);
        }
      } catch {
        if (!request.signal.aborted) reportError("Server tidak dapat dihubungi.", true);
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
  const label = CI_LABEL[state] ?? state.replaceAll("_", " ");

  return (
    <section className="mb-4 border border-[var(--color-charcoal)] bg-[var(--color-paper)] p-3 text-xs" aria-label="Tes regresi harga checkout">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-mono font-bold uppercase tracking-wide">GitHub Actions · PR #{prNumber}</h3>
        <button type="button" disabled={busy} onClick={() => setRefresh((value) => value + 1)}
          className="inline-flex min-h-8 items-center gap-1.5 border border-[var(--color-charcoal)] bg-[var(--color-white)] px-2 font-semibold disabled:opacity-60">
          <RefreshCw size={13} aria-hidden="true" className={busy ? "animate-spin" : ""} />
          {busy ? "Memeriksa…" : "Muat ulang"}
        </button>
      </div>
      <div aria-live="polite" className="mt-2 space-y-2">
        {error && <p className="font-semibold wrap-anywhere">{error}</p>}
        {(check || !error) && (
          <div className="flex flex-wrap items-center gap-2">
            <span className={`border border-[var(--color-charcoal)] px-2 py-1 font-mono font-bold uppercase ${badgeColor(showPrevious, check?.conclusion)}`}>
              {showPrevious && "Hasil terakhir · "}{label}
            </span>
            <span>Checkout Pricing</span>
            {check && <code title={check.headSha}>{check.headSha.slice(0, 8)}</code>}
            {check?.durationSeconds != null && <span>{check.durationSeconds} detik</span>}
          </div>
        )}
        {passed && !showPrevious && <p>Bug muncul pada commit awal. Tes regresi dan seluruh tes sandbox lulus setelah perbaikan.</p>}
      </div>
      {check && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--color-charcoal)]/30 pt-2">
          <span>Diperiksa {formatTimestamp(check.checkedAt)}{check.attempt && ` · Percobaan ${check.attempt}`}</span>
          {check.runUrl && (
            <a href={check.runUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-bold underline">
              Buka GitHub Actions <ExternalLink size={13} aria-hidden="true" />
            </a>
          )}
        </div>
      )}
    </section>
  );
}
