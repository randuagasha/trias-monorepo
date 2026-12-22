"use client";

import { AlertBanner } from "@/components/ui/alert-banner";
import { EmptyState } from "@/components/ui/empty-state";
import { LoadingSkeleton } from "@/components/ui/loading-skeleton";
import { WorkspaceShell, useWorkspaceAuth } from "@/components/workspace/workspace-shell";
import { api } from "@/lib/api-client";
import { extractApiError, getAuthHeaders } from "@/lib/auth";
import { formatTimestamp } from "@/lib/incident-ui";
import { ChevronRight, RefreshCw, Search, X } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { RunbookInspector, type Runbook } from "./runbook-inspector";

type ArchiveResult = { key: string } & ({ items: Runbook[] } | { error: string });

function HighlightedTitle({ title, query }: { title: string; query: string }) {
  const index = query ? title.toLowerCase().indexOf(query.toLowerCase()) : -1;
  if (index < 0) return title;
  return (
    <>
      {title.slice(0, index)}
      <mark>{title.slice(index, index + query.length)}</mark>
      {title.slice(index + query.length)}
    </>
  );
}

function RunbooksArchiveContent() {
  const { demoResetVersion } = useWorkspaceAuth();
  const [search, setSearch] = useState("");
  const [appliedQuery, setAppliedQuery] = useState("");
  const [reload, setReload] = useState(0);
  const [result, setResult] = useState<ArchiveResult>();
  const [selectedId, setSelectedId] = useState<string>();
  const [reading, setReading] = useState(false);
  const searchInput = useRef<HTMLInputElement>(null);
  const readerHeading = useRef<HTMLHeadingElement>(null);
  const libraryFocus = useRef<string | undefined>(undefined);
  const searchTerm = search.trim();
  const requestKey = JSON.stringify([demoResetVersion, reload, appliedQuery]);

  useEffect(() => {
    if (searchTerm === appliedQuery) return;
    const timer = window.setTimeout(() => setAppliedQuery(searchTerm), 280);
    return () => window.clearTimeout(timer);
  }, [searchTerm, appliedQuery]);

  useEffect(() => {
    let active = true;

    async function load() {
      try {
        const response = await api.api.runbooks.get({
          headers: getAuthHeaders(),
          query: appliedQuery ? { q: appliedQuery } : {},
        });
        if (!active) return;
        setResult(
          response.error || !response.data?.items
            ? {
                key: requestKey,
                error: extractApiError(response.error, "Pustaka runbook tidak dapat dimuat."),
              }
            : { key: requestKey, items: response.data.items },
        );
      } catch {
        if (active)
          setResult({ key: requestKey, error: "Server TRIASE tidak dapat dihubungi." });
      }
    }

    void load();
    return () => {
      active = false;
    };
  }, [appliedQuery, requestKey]);

  const current =
    searchTerm === appliedQuery && result?.key === requestKey ? result : undefined;
  const items = current && "items" in current ? current.items : [];
  const selected = items.find(({ id }) => id === selectedId) ?? items[0];
  const activeId = selected?.id;
  const hasError = current && "error" in current;
  const isLoading = !current;

  useEffect(() => {
    if (reading) {
      const heading = readerHeading.current;
      const back = heading?.closest(".playbook-reader")?.querySelector(".playbook-back");
      if (back?.getClientRects().length) heading?.focus();
    } else if (libraryFocus.current) {
      (
        document.getElementById("runbook-entry-" + libraryFocus.current) ?? searchInput.current
      )?.focus();
      libraryFocus.current = undefined;
    }
  }, [reading, activeId]);

  function clearSearch() {
    setSearch("");
    setAppliedQuery("");
    setReading(false);
    searchInput.current?.focus();
  }

  function applySearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAppliedQuery(searchTerm);
  }

  function refresh() {
    setAppliedQuery(searchTerm);
    setReload((value) => value + 1);
  }

  return (
    <div className="playbooks">
      <header className="playbook-header">
        <div>
          <p className="playbook-section-label">RUNBOOKS / KNOWLEDGE</p>
          <h1 data-scroll-reveal="rise">Operational Playbooks</h1>
          <p className="playbook-subtitle">
            Temukan gejala, akar masalah, dan panduan pemulihan dari resolusi insiden yang
            diarsipkan.
          </p>
        </div>
        <button
          className="playbook-button"
          type="button"
          onClick={refresh}
          disabled={isLoading}
        >
          <RefreshCw size={15} aria-hidden="true" /> Muat ulang
        </button>
      </header>

      <form className="playbook-toolbar" role="search" onSubmit={applySearch}>
        <label>
          <span className="playbook-section-label">Cari runbook</span>
          <span className="playbook-search-field">
            <Search size={17} aria-hidden="true" />
            <input
              ref={searchInput}
              type="search"
              value={search}
              placeholder="Judul, gejala, akar masalah, atau resolusi"
              onChange={(event) => {
                setSearch(event.target.value);
                setReading(false);
              }}
            />
            {search && (
              <button type="button" onClick={clearSearch} aria-label="Hapus pencarian">
                <X size={17} aria-hidden="true" />
              </button>
            )}
          </span>
        </label>
        <p role="status" className="playbook-result-count">
          {isLoading
            ? searchTerm
              ? "Mencari runbook…"
              : "Memuat pustaka…"
            : hasError
              ? "Pustaka belum tersedia"
              : searchTerm
                ? items.length + " hasil pencarian"
                : items.length + " runbook"}
        </p>
      </form>

      {hasError ? (
        <AlertBanner
          action={
            <button className="playbook-button" type="button" onClick={refresh}>
              Coba lagi
            </button>
          }
        >
          {current.error}
        </AlertBanner>
      ) : isLoading ? (
        <LoadingSkeleton label="Memuat pustaka runbook" />
      ) : !selected ? (
        <EmptyState
          title={searchTerm ? "Tidak ada hasil yang cocok" : "Belum ada runbook di pustaka"}
        >
          {searchTerm ? (
            <>
              <p>Ubah kata kunci atau hapus pencarian untuk melihat entri lain.</p>
              <button className="playbook-button mt-3" type="button" onClick={clearSearch}>
                Hapus pencarian
              </button>
            </>
          ) : (
            "Runbook muncul setelah Tech Lead mengarsipkan resolusi insiden."
          )}
        </EmptyState>
      ) : (
        <div className="playbook-workspace" data-reading={reading}>
          <section className="playbook-library" aria-labelledby="playbook-library-title">
            <h2 id="playbook-library-title" data-scroll-reveal="rise">Pustaka runbook</h2>
            <ul role="list">
              {items.map((book) => (
                <li key={book.id}>
                  <button
                    className="playbook-entry"
                    type="button"
                    id={"runbook-entry-" + book.id}
                    aria-current={activeId === book.id ? "true" : undefined}
                    onClick={() => {
                      setSelectedId(book.id);
                      setReading(true);
                    }}
                  >
                    <span className="playbook-entry-id" title={book.id}>
                      …{book.id.slice(-8)}
                    </span>
                    <strong>
                      <HighlightedTitle title={book.title} query={appliedQuery} />
                    </strong>
                    <span className="playbook-entry-context">
                      {book.serviceId
                        ? (book.serviceName ?? book.serviceSlug ?? "Layanan terhubung")
                        : "Tanpa layanan"}
                      {book.sourceIncidentId && (
                        <span>{book.sourceIncidentCode ?? "Insiden terkait"}</span>
                      )}
                    </span>
                    <time dateTime={new Date(book.createdAt).toJSON() ?? undefined}>
                      {formatTimestamp(book.createdAt)}
                    </time>
                    <ChevronRight
                      size={15}
                      className="playbook-entry-arrow"
                      aria-hidden="true"
                    />
                  </button>
                </li>
              ))}
            </ul>
          </section>
          <RunbookInspector
            key={selected.id}
            runbook={selected}
            headingRef={readerHeading}
            onBack={() => {
              libraryFocus.current = selected.id;
              setReading(false);
            }}
          />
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
