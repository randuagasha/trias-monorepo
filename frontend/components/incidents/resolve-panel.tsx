"use client";

import { useState, type FormEvent } from "react";
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  Loader2,
} from "lucide-react";
import { api } from "@/lib/api-client";
import { extractApiError, getAuthHeaders } from "@/lib/auth";
import type { IncidentDetail } from "./types";

interface ResolvePanelProps {
  incident: IncidentDetail;
  onResolved: (result: { runbookTitle: string | null }) => void;
}

export function ResolvePanel({ incident, onResolved }: ResolvePanelProps) {
  const [saveAsRunbook, setSaveAsRunbook] = useState(true);
  const [runbookTitle, setRunbookTitle] = useState("");
  const [isResolving, setIsResolving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isResolving) return;

    const trimmedTitle = runbookTitle.trim();
    if (saveAsRunbook && trimmedTitle.length > 0 && trimmedTitle.length < 3) {
      setErrorMessage("Judul runbook minimal 3 karakter jika diisi.");
      return;
    }

    setIsResolving(true);
    setErrorMessage(null);

    try {
      const response = await api.api
        .incidents({ id: incident.id })
        .resolve.post(
          {
            saveAsRunbook,
            ...(saveAsRunbook && trimmedTitle
              ? { runbookTitle: trimmedTitle }
              : {}),
          },
          { headers: getAuthHeaders() },
        );

      if (response.error || !response.data) {
        setErrorMessage(
          extractApiError(response.error, "Gagal menuntaskan insiden."),
        );
        return;
      }

      onResolved({
        runbookTitle: response.data.runbook?.title ?? null,
      });
    } catch {
      setErrorMessage(
        "Tidak dapat terhubung ke server saat menuntaskan insiden.",
      );
    } finally {
      setIsResolving(false);
    }
  };

  return (
    <section className="rounded-none border-2 border-[var(--color-charcoal)] bg-[var(--color-sage)] p-5 shadow-[6px_6px_0_var(--color-charcoal)]">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-charcoal)] pb-3">
        <div className="flex items-center gap-2">
          <CheckCircle2 size={18} strokeWidth={2.2} aria-hidden="true" />
          <div>
            <h2 className="m-0 font-mono text-xs font-extrabold uppercase tracking-[0.14em]">
              03 // Tuntaskan Insiden & Arsipkan Runbook (TECH_LEAD)
            </h2>
            <span className="font-mono text-[10px] font-semibold">
              Status insiden akan berubah ke RESOLVED dan kesehatan layanan terkait kembali OPERATIONAL
            </span>
          </div>
        </div>
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="mb-3 flex items-center gap-2 rounded-none border border-[var(--color-charcoal)] bg-[var(--color-dusty-rose)] p-3 font-mono text-xs font-semibold"
        >
          <AlertCircle size={14} aria-hidden="true" />
          <span>{errorMessage}</span>
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="flex flex-col gap-3.5"
        noValidate
      >
        <label className="inline-flex cursor-pointer items-center gap-2.5 self-start rounded-none border border-[var(--color-charcoal)] bg-[var(--color-white)] px-3 py-2 font-mono text-xs font-bold">
          <input
            type="checkbox"
            checked={saveAsRunbook}
            disabled={isResolving}
            onChange={(e) => setSaveAsRunbook(e.target.checked)}
            className="h-4 w-4 accent-[var(--color-charcoal)]"
          />
          <BookOpen size={14} aria-hidden="true" />
          <span>Arsipkan resolusi ini sebagai entri baru di Runbooks</span>
        </label>

        {saveAsRunbook && (
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="resolve-runbook-title"
              className="font-mono text-[10px] font-bold uppercase tracking-[0.1em]"
            >
              Judul Runbook (Opsional — kosongkan untuk judul otomatis)
            </label>
            <input
              id="resolve-runbook-title"
              type="text"
              value={runbookTitle}
              disabled={isResolving}
              onChange={(e) => {
                setRunbookTitle(e.target.value);
                if (errorMessage) setErrorMessage(null);
              }}
              placeholder={`Resolusi ${incident.code}: ${incident.title}`}
              className="h-10 rounded-none border border-[var(--color-charcoal)] bg-[var(--color-white)] px-3 text-xs font-medium outline-none focus:shadow-[3px_3px_0_var(--color-charcoal)]"
            />
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={isResolving}
            className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-none border-2 border-[var(--color-charcoal)] bg-[var(--color-charcoal)] px-5 font-mono text-[11px] font-extrabold uppercase tracking-[0.12em] text-[var(--color-paper)] shadow-[4px_4px_0_var(--color-paper)] transition-[transform,box-shadow,background-color] duration-120 ease-out hover:-translate-x-px hover:-translate-y-px hover:bg-[var(--color-white)] hover:text-[var(--color-charcoal)] hover:shadow-[4px_4px_0_var(--color-charcoal)] disabled:cursor-wait disabled:opacity-65 motion-reduce:transition-none"
          >
            {isResolving ? (
              <Loader2 size={14} className="animate-spin" aria-hidden="true" />
            ) : (
              <CheckCircle2 size={14} aria-hidden="true" />
            )}
            <span>{isResolving ? "Menuntaskan..." : "Resolve Insiden"}</span>
          </button>
        </div>
      </form>
    </section>
  );
}
