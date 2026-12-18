"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import {
  AlertCircle,
  ArrowUpRight,
  BookOpen,
  Clock,
  RefreshCw,
  Search,
  Server,
  X,
} from "lucide-react";
import {
  WorkspaceShell,
  useWorkspaceAuth,
} from "@/components/workspace/workspace-shell";
import { api } from "@/lib/api-client";
import { extractApiError, getAuthHeaders } from "@/lib/auth";
import { formatTimestamp } from "@/lib/incident-ui";

interface RunbookItem {
  id: string;
  title: string;
  serviceId: string | null;
  serviceSlug: string | null;
  serviceName: string | null;
  symptomPattern: string;
  rootCauseSummary: string;
  resolutionSteps: string;
  sourceIncidentId: string | null;
  sourceIncidentCode: string | null;
  createdAt: string | Date;
}

function RunbooksArchiveContent() {
  const { demoResetVersion } = useWorkspaceAuth();

  const [searchInput, setSearchInput] = useState("");
  const [appliedQuery, setAppliedQuery] = useState("");
  const [items, setItems] = useState<RunbookItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    let active = true;

    async function fetchRunbooks() {
      try {
        const response = await api.api.runbooks.get({
          headers: getAuthHeaders(),
          query: appliedQuery ? { q: appliedQuery } : {},
        });

        if (!active) return;

        if (response.error || !response.data?.items) {
          setLoadError(
            extractApiError(
              response.error,
              "Gagal memuat basis pengetahuan runbook.",
            ),
          );
          return;
        }

        setLoadError(null);
        setItems(response.data.items as RunbookItem[]);
      } catch {
        if (active) {
          setLoadError("Tidak dapat terhubung ke server backend TRIASE.");
        }
      } finally {
        if (active) {
          setIsLoading(false);
        }
      }
    }

    void fetchRunbooks();
    return () => {
      active = false;
    };
  }, [appliedQuery, demoResetVersion, reloadTick]);

  const handleSearchSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = searchInput.trim();
    setIsLoading(true);
    setLoadError(null);
    if (trimmed === appliedQuery) {
      setReloadTick((prev) => prev + 1);
    } else {
      setAppliedQuery(trimmed);
    }
  };

  const handleResetSearch = () => {
    setSearchInput("");
    setIsLoading(true);
    setLoadError(null);
    if (appliedQuery === "") {
      setReloadTick((prev) => prev + 1);
    } else {
      setAppliedQuery("");
    }
  };

  const handleRefresh = () => {
    setIsLoading(true);
    setLoadError(null);
    setReloadTick((prev) => prev + 1);
  };

  return (
    <div className="flex flex-col gap-6">
      <section className="grid grid-cols-1 gap-5 border-b-2 border-[var(--color-charcoal)] pb-6 lg:grid-cols-[1.15fr_0.85fr] lg:items-end">
        <div>
          <p className="mb-2 inline-flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--color-muted-on-light)]">
            <span className="h-px w-6 bg-[var(--color-charcoal)]" aria-hidden="true" />
            <span>KNOWLEDGE ARCHIVE // 03</span>
          </p>
          <h1 className="m-0 font-sans text-[clamp(32px,4vw,52px)] font-[850] uppercase leading-[0.95] tracking-[-0.045em]">
            Runbooks Archive
          </h1>
          <p className="mt-2.5 max-w-2xl font-mono text-xs leading-relaxed text-[var(--color-muted-on-light)]">
            Arsip pola insiden historis dan prosedur mitigasi terverifikasi. Basis pengetahuan ini juga dibaca otomatis oleh tool <code className="bg-[var(--color-white)] px-1">search_runbooks</code> saat investigasi AI.
          </p>
        </div>

        <form
          onSubmit={handleSearchSubmit}
          className="flex flex-col gap-2 rounded-none border-2 border-[var(--color-charcoal)] bg-[var(--color-white)] p-3.5 shadow-[5px_5px_0_var(--color-charcoal)]"
        >
          <label
            htmlFor="runbook-search-input"
            className="font-mono text-[10px] font-bold uppercase tracking-[0.12em] text-[var(--color-muted-on-light)]"
          >
            Pencarian Server-Side (?q=)
          </label>
          <div className="flex flex-wrap gap-2">
            <div className="flex min-w-0 flex-1 items-center rounded-none border border-[var(--color-charcoal)] bg-[var(--color-paper)] focus-within:bg-[var(--color-white)]">
              <span
                className="grid h-10 w-9 shrink-0 place-items-center border-r border-[rgba(52,58,54,0.2)] text-[var(--color-muted-on-light)]"
                aria-hidden="true"
              >
                <Search size={14} />
              </span>
              <input
                id="runbook-search-input"
                type="search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Cari gejala, pool, concurrency, retry..."
                className="h-10 min-w-0 flex-1 border-0 bg-transparent px-3 text-xs font-medium outline-none"
              />
            </div>

            <button
              type="submit"
              className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-none border border-[var(--color-charcoal)] bg-[var(--color-sage)] px-4 font-mono text-[10px] font-extrabold uppercase tracking-[0.1em] shadow-[2px_2px_0_var(--color-charcoal)] hover:bg-[var(--color-powder-blue)]"
            >
              <Search size={12} aria-hidden="true" />
              <span>Cari</span>
            </button>

            {(appliedQuery || searchInput) && (
              <button
                type="button"
                onClick={handleResetSearch}
                className="inline-flex min-h-10 cursor-pointer items-center gap-1 rounded-none border border-[var(--color-charcoal)] bg-[var(--color-paper)] px-3 font-mono text-[10px] font-bold uppercase"
              >
                <X size={12} aria-hidden="true" />
                <span>Reset</span>
              </button>
            )}
          </div>
        </form>
      </section>

      <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[10px] font-bold uppercase tracking-[0.08em]">
        <span>
          Menampilkan {items.length} runbook
          {appliedQuery ? ` untuk kata kunci "${appliedQuery}"` : ""}
        </span>
        <button
          type="button"
          onClick={handleRefresh}
          disabled={isLoading}
          className="inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-none border border-[var(--color-charcoal)] bg-[var(--color-white)] px-3 shadow-[2px_2px_0_var(--color-charcoal)] hover:bg-[var(--color-sage)] disabled:cursor-wait disabled:opacity-65"
        >
          <RefreshCw
            size={11}
            className={isLoading ? "animate-spin" : ""}
            aria-hidden="true"
          />
          <span>Muat Ulang</span>
        </button>
      </div>

      {loadError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-none border-2 border-[var(--color-charcoal)] bg-[var(--color-dusty-rose)] p-4 shadow-[4px_4px_0_var(--color-charcoal)]"
        >
          <div className="flex items-center gap-2 font-mono text-xs font-semibold">
            <AlertCircle size={16} aria-hidden="true" />
            <span>{loadError}</span>
          </div>
          <button
            type="button"
            onClick={handleRefresh}
            className="min-h-8 cursor-pointer rounded-none border border-[var(--color-charcoal)] bg-[var(--color-paper)] px-3 font-mono text-[10px] font-bold uppercase"
          >
            Coba Lagi
          </button>
        </div>
      )}

      {isLoading ? (
        <div className="flex flex-col gap-4">
          {[1, 2].map((idx) => (
            <div
              key={idx}
              className="h-56 animate-pulse rounded-none border-2 border-[var(--color-charcoal)] bg-[var(--color-white)]"
            />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-none border-2 border-[var(--color-charcoal)] bg-[var(--color-white)] p-10 text-center shadow-[4px_4px_0_var(--color-charcoal)]">
          <p className="font-mono text-xs font-bold uppercase tracking-[0.12em]">
            Tidak ada runbook yang cocok
          </p>
          <p className="mt-1.5 text-xs text-[var(--color-muted-on-light)]">
            {appliedQuery
              ? `Tidak ditemukan entri untuk pencarian "${appliedQuery}". Coba kata kunci lain atau reset pencarian.`
              : "Runbook baru akan muncul otomatis saat Tech Lead menuntaskan insiden dengan opsi Simpan ke Runbooks."}
          </p>
          {appliedQuery && (
            <button
              type="button"
              onClick={handleResetSearch}
              className="mt-4 inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-none border border-[var(--color-charcoal)] bg-[var(--color-sage)] px-4 font-mono text-[10px] font-bold uppercase shadow-[2px_2px_0_var(--color-charcoal)]"
            >
              Reset Pencarian
            </button>
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-5">
          {items.map((runbook, idx) => (
            <article
              key={runbook.id}
              className="rounded-none border-2 border-[var(--color-charcoal)] bg-[var(--color-white)] shadow-[6px_6px_0_var(--color-charcoal)]"
            >
              <header className="flex flex-wrap items-start justify-between gap-3 border-b-2 border-[var(--color-charcoal)] bg-[var(--color-paper)] px-5 py-4">
                <div className="min-w-0 flex-1">
                  <div className="mb-2 flex flex-wrap items-center gap-2">
                    <span className="border border-[var(--color-charcoal)] bg-[var(--color-charcoal)] px-2 py-0.5 font-mono text-[10px] font-bold text-[var(--color-paper)]">
                      RB-{String(idx + 1).padStart(2, "0")}
                    </span>
                    {(runbook.serviceName || runbook.serviceSlug) && (
                      <span className="inline-flex items-center gap-1 border border-[var(--color-charcoal)] bg-[var(--color-powder-blue)] px-2 py-0.5 font-mono text-[10px] font-bold uppercase">
                        <Server size={11} aria-hidden="true" />
                        <span>{runbook.serviceName ?? runbook.serviceSlug}</span>
                      </span>
                    )}
                    {runbook.sourceIncidentId && runbook.sourceIncidentCode && (
                      <Link
                        href={`/incidents/${runbook.sourceIncidentId}`}
                        className="inline-flex items-center gap-1 border border-[var(--color-charcoal)] bg-[var(--color-sage)] px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-[var(--color-charcoal)] no-underline hover:bg-[var(--color-white)]"
                      >
                        <span>Asal: {runbook.sourceIncidentCode}</span>
                        <ArrowUpRight size={11} aria-hidden="true" />
                      </Link>
                    )}
                  </div>
                  <h2 className="m-0 flex items-center gap-2 font-sans text-lg font-extrabold leading-snug">
                    <BookOpen size={17} strokeWidth={2.2} className="shrink-0" aria-hidden="true" />
                    <span>{runbook.title}</span>
                  </h2>
                </div>

                <span className="inline-flex shrink-0 items-center gap-1 font-mono text-[10px] font-semibold text-[var(--color-muted-on-light)]">
                  <Clock size={11} aria-hidden="true" />
                  <span>{formatTimestamp(runbook.createdAt)}</span>
                </span>
              </header>

              <div className="grid grid-cols-1 divide-y divide-[var(--color-charcoal)] lg:grid-cols-3 lg:divide-x lg:divide-y-0">
                <section className="p-4 sm:p-5">
                  <h3 className="m-0 mb-2 font-mono text-[10px] font-extrabold uppercase tracking-[0.12em] text-[var(--color-muted-on-light)]">
                    01 // Pola Gejala
                  </h3>
                  <p className="m-0 whitespace-pre-line font-mono text-xs leading-relaxed text-[var(--color-charcoal)]">
                    {runbook.symptomPattern}
                  </p>
                </section>

                <section className="p-4 sm:p-5">
                  <h3 className="m-0 mb-2 font-mono text-[10px] font-extrabold uppercase tracking-[0.12em] text-[var(--color-muted-on-light)]">
                    02 // Ringkasan Akar Masalah
                  </h3>
                  <p className="m-0 text-xs leading-relaxed text-[var(--color-charcoal)]">
                    {runbook.rootCauseSummary}
                  </p>
                </section>

                <section className="bg-[var(--color-paper)] p-4 sm:p-5">
                  <h3 className="m-0 mb-2 font-mono text-[10px] font-extrabold uppercase tracking-[0.12em] text-[var(--color-charcoal)]">
                    03 // Langkah Resolusi
                  </h3>
                  <p className="m-0 whitespace-pre-line text-xs font-medium leading-relaxed text-[var(--color-charcoal)]">
                    {runbook.resolutionSteps}
                  </p>
                </section>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

export default function RunbooksPage() {
  return (
    <WorkspaceShell>
      <RunbooksArchiveContent />
    </WorkspaceShell>
  );
}
