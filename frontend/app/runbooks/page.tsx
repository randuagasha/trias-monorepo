"use client";

import { AlertBanner } from "@/components/ui/alert-banner";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { LoadingSkeleton } from "@/components/ui/loading-skeleton";
import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { ArrowUpRight, BookOpen, Clock, RefreshCw, Search, Server, X } from "lucide-react";
import { WorkspaceShell, useWorkspaceAuth } from "@/components/workspace/workspace-shell";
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
              "Could not load runbooks.",
            ),
          );
          return;
        }

        setLoadError(null);
        setItems(response.data.items as RunbookItem[]);
      } catch {
        if (active) {
          setLoadError("Could not reach the TRIASE server.");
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
    <div className="flex flex-col gap-5">
      <PageHeader title="Runbooks" description="Find symptoms, root causes, and verified resolutions.">
        <form
          onSubmit={handleSearchSubmit}
          className="flex flex-col gap-2 rounded-none border border-[var(--color-charcoal)] bg-[var(--color-white)] p-3.5"
        >
          <label
            htmlFor="runbook-search-input"
            className="font-mono text-[10px] font-bold uppercase tracking-[0.12em] text-[var(--color-muted-on-light)]"
          >
            Search runbooks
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
                placeholder="Search symptoms, connection pools, or retries…"
                className="h-10 min-w-0 flex-1 border-0 bg-transparent px-3 text-xs font-medium outline-none"
              />
            </div>

            <button
              type="submit"
              className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-none border border-[var(--color-charcoal)] bg-[var(--color-sage)] px-4 font-mono text-[10px] font-extrabold uppercase tracking-[0.1em] hover:bg-[var(--color-powder-blue)]"
            >
              <Search size={12} aria-hidden="true" />
              <span>Search</span>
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
      </PageHeader>

      <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[10px] font-bold uppercase tracking-[0.08em]">
        <span>
          Showing {items.length} {items.length === 1 ? "runbook" : "runbooks"}
          {appliedQuery ? ` matching "${appliedQuery}"` : ""}
        </span>
        <button
          type="button"
          onClick={handleRefresh}
          disabled={isLoading}
          className="inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-none border border-[var(--color-charcoal)] bg-[var(--color-white)] px-3 hover:bg-[var(--color-sage)] disabled:cursor-wait disabled:opacity-65"
        >
          <RefreshCw
            size={11}
            className={isLoading ? "animate-spin" : ""}
            aria-hidden="true"
          />
          <span>Refresh</span>
        </button>
      </div>

      {loadError && (
        <AlertBanner action={
          <button
            type="button"
            onClick={handleRefresh}
            className="min-h-8 cursor-pointer rounded-none border border-[var(--color-charcoal)] bg-[var(--color-paper)] px-3 font-mono text-[10px] font-bold uppercase"
          >
            Retry
          </button>
        }>{loadError}</AlertBanner>
      )}

      {isLoading ? (
        <LoadingSkeleton />
      ) : items.length === 0 ? (
        <EmptyState title="No runbooks found">
          {appliedQuery ? 'Try a different search or reset the filter.' : 'Runbooks appear here when a Tech Lead archives an incident resolution.'}
          {appliedQuery && <button type="button" onClick={handleResetSearch} className="ml-2 underline">Clear search</button>}
        </EmptyState>
      ) : (
        <div className="flex flex-col gap-5">
          {items.map((runbook, idx) => (
            <article
              key={runbook.id}
              className="rounded-none border border-[var(--color-charcoal)] bg-[var(--color-white)]"
            >
              <header className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--color-charcoal)] bg-[var(--color-paper)] px-5 py-4">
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
                        <span>Source: {runbook.sourceIncidentCode}</span>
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

              <div className="grid grid-cols-1 divide-y divide-[var(--color-charcoal)]/30 lg:grid-cols-3 lg:divide-x lg:divide-y-0">
                <section className="p-4 sm:p-5">
                  <h3 className="m-0 mb-2 font-mono text-[10px] font-extrabold uppercase tracking-[0.12em] text-[var(--color-muted-on-light)]">
                    Symptoms
                  </h3>
                  <p className="m-0 whitespace-pre-line font-mono text-xs leading-relaxed text-[var(--color-charcoal)]">
                    {runbook.symptomPattern}
                  </p>
                </section>

                <section className="p-4 sm:p-5">
                  <h3 className="m-0 mb-2 font-mono text-[10px] font-extrabold uppercase tracking-[0.12em] text-[var(--color-muted-on-light)]">
                    Root cause
                  </h3>
                  <p className="m-0 text-xs leading-relaxed text-[var(--color-charcoal)]">
                    {runbook.rootCauseSummary}
                  </p>
                </section>

                <section className="bg-[var(--color-paper)] p-4 sm:p-5">
                  <h3 className="m-0 mb-2 font-mono text-[10px] font-extrabold uppercase tracking-[0.12em] text-[var(--color-charcoal)]">
                    Resolution steps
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
