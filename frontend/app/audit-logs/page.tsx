"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, ChevronRight, RefreshCw, Search } from "lucide-react";
import { AlertBanner } from "@/components/ui/alert-banner";
import { EmptyState } from "@/components/ui/empty-state";
import { LoadingSkeleton } from "@/components/ui/loading-skeleton";
import { WorkspaceShell, useWorkspaceAuth } from "@/components/workspace/workspace-shell";
import { api } from "@/lib/api-client";
import { roleLabel, extractApiError, getAuthHeaders } from "@/lib/auth";
import { formatTimestamp } from "@/lib/incident-ui";
import {
  actorLabel,
  eventIcon,
  eventLabel,
  eventSeverity,
  type AuditEvent,
} from "./audit-event";
import { IntegrationMonitor } from "./integration-monitor";
import { EventInspector } from "./event-inspector";

type LoadResult = { key: string } & ({ events: AuditEvent[]; archivedRunbooks: number } | { error: string });
type IncidentOption = { id: string; code: string | null; title?: string };
const EMPTY_EVENTS: AuditEvent[] = [];
const LINKED = "linked";
const UNLINKED = "unlinked";

function AuditLedgerContent() {
  const { user, demoResetVersion } = useWorkspaceAuth();
  const [association, setAssociation] = useState("");
  const [incidentOptions, setIncidentOptions] = useState<IncidentOption[]>([]);
  const [result, setResult] = useState<LoadResult>();
  const [revision, setRevision] = useState(0);
  const [search, setSearch] = useState("");
  const [action, setAction] = useState("");
  const [actor, setActor] = useState<{ id: string; label: string }>();
  const [selectedId, setSelectedId] = useState<string>();
  const heading = useRef<HTMLHeadingElement>(null);
  const searchField = useRef<HTMLInputElement>(null);
  const returnFocus = useRef<string | undefined>(undefined);

  const incidentId = association === LINKED || association === UNLINKED ? "" : association;
  const key = JSON.stringify([incidentId, demoResetVersion, revision]);

  useEffect(() => {
    let active = true;
    void api.api.incidents.get({ headers: getAuthHeaders(), query: {} }).then(
      ({ data, error }) => {
        if (active && !error && data?.items) {
          setIncidentOptions(data.items.map(({ id, code, title }) => ({ id, code, title })));
        }
      },
      () => {
        /* The ledger can use references in its own records. */
      },
    );
    return () => {
      active = false;
    };
  }, [demoResetVersion, revision]);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const response = await api.api["audit-logs"].get({
          headers: getAuthHeaders(),
          query: incidentId ? { incidentId } : {},
        });
        if (!active) return;
        setResult(
          response.error || !response.data?.items
            ? {
                key,
                error: extractApiError(response.error, "Riwayat aktivitas gagal dimuat."),
              }
            : { key, events: response.data.items, archivedRunbooks: response.data.archivedRunbooks },
        );
      } catch {
        if (active) setResult({ key, error: "Server TRIASE tidak dapat dihubungi." });
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [incidentId, key]);

  const current = result?.key === key ? result : undefined;
  const loaded = current && "events" in current ? current.events : EMPTY_EVENTS;
  const error = current && "error" in current ? current.error : undefined;
  const loading = !current;
  const term = search.trim().toLowerCase();
  const hasFilters = Boolean(term || action || actor || association);
  const actors = new Map<string, string>();
  const incidents = new Map(incidentOptions.map((incident) => [incident.id, incident]));
  const actions = new Set<string>();
  for (const event of loaded) {
    if (event.actorId) actors.set(event.actorId, actorLabel(event));
    if (event.incidentId && !incidents.has(event.incidentId)) {
      incidents.set(event.incidentId, { id: event.incidentId, code: event.incidentCode });
    }
    actions.add(event.action);
  }
  const actorCount = actors.size;
  if (actor && !actors.has(actor.id)) actors.set(actor.id, actor.label);
  if (action) actions.add(action);
  if (incidentId && !incidents.has(incidentId))
    incidents.set(incidentId, { id: incidentId, code: null });

  const events = loaded.filter(
    (event) =>
      (!action || event.action === action) &&
      (!actor || event.actorId === actor.id) &&
      (association !== LINKED || Boolean(event.incidentId)) &&
      (association !== UNLINKED || !event.incidentId) &&
      [
        event.action,
        eventLabel(event.action),
        event.actorName,
        event.actorEmail,
        event.actorId,
        event.incidentCode,
      ].some((value) => value?.toLowerCase().includes(term)),
  );
  const selected = events.find((event) => event.id === selectedId);
  const activeId = selected?.id;

  useEffect(() => {
    if (activeId) {
      const title = heading.current;
      const back = title?.closest(".ledger-inspector")?.querySelector(".ledger-back");
      if (back?.getClientRects().length) title?.focus();
    } else if (returnFocus.current) {
      (
        document.getElementById("audit-event-" + returnFocus.current) ?? searchField.current
      )?.focus();
      returnFocus.current = undefined;
    }
  }, [activeId]);

  function refresh() {
    setRevision((value) => value + 1);
  }
  function clearFilters() {
    setSearch("");
    setAction("");
    setActor(undefined);
    setAssociation("");
    searchField.current?.focus();
  }
  function closeInspector() {
    returnFocus.current = activeId;
    setSelectedId(undefined);
  }

  return (
    <div className="audit-ledger">
      <header className="ledger-header">
        <div>
          <p className="ledger-label">AUDIT</p>
          <h1 data-scroll-reveal="rise">Riwayat Aktivitas</h1>
          <p>
            Lihat siapa yang melakukan tindakan, kapan, dan insiden apa yang terkait.
          </p>
        </div>
        <button className="ledger-button" type="button" onClick={refresh} disabled={loading}>
          <RefreshCw size={15} aria-hidden="true" /> Muat ulang
        </button>
      </header>
      {user.role === "TECH_LEAD" && <IntegrationMonitor key={user.projectId + ":" + demoResetVersion + ":" + revision} />}
      <dl className="ledger-overview" data-scroll-stagger aria-label="Ringkasan hasil yang dimuat">
        <div data-scroll-reveal="rise">
          <dt>Aktivitas dimuat</dt>
          <dd>{loading || error ? "—" : loaded.length}</dd>
        </div>
        <div data-scroll-reveal="rise">
          <dt>Terkait insiden</dt>
          <dd>
            {loading || error ? "—" : loaded.filter(({ incidentId }) => incidentId).length}
          </dd>
        </div>
        <div data-scroll-reveal="rise">
          <dt>Runbook diarsipkan</dt>
          <dd>
            {current && "events" in current ? current.archivedRunbooks : "—"}
          </dd>
        </div>
        <div data-scroll-reveal="rise">
          <dt>Pengguna</dt>
          <dd>{loading || error ? "—" : actorCount}</dd>
        </div>
      </dl>
      <section className="ledger-filters" aria-label="Pencarian dan filter aktivitas">
        <label className="ledger-search">
          <span className="ledger-label">Cari aktivitas</span>
          <span className="ledger-search-field">
            <Search size={16} aria-hidden="true" />
            <input
              ref={searchField}
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Aktivitas, pengguna, atau kode"
            />
          </span>
        </label>
        <label>
          <span className="ledger-label">Jenis aktivitas</span>
          <select
            value={action}
            data-filtered={Boolean(action)}
            onChange={(event) => setAction(event.target.value)}
          >
            <option value="">Semua tipe</option>
            {[...actions].sort().map((value) => (
              <option value={value} key={value}>
                {eventLabel(value)}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className="ledger-label">Pengguna</span>
          <select
            value={actor?.id ?? ""}
            data-filtered={Boolean(actor)}
            onChange={(event) => {
              const id = event.target.value;
              setActor(id ? { id, label: actors.get(id) ?? id } : undefined);
            }}
          >
            <option value="">Semua pengguna</option>
            {[...actors]
              .sort((a, b) => a[1].localeCompare(b[1], "id"))
              .map(([id, name]) => (
                <option value={id} key={id}>
                  {name}
                </option>
              ))}
          </select>
        </label>
        <label>
          <span className="ledger-label">Referensi insiden</span>
          <select
            value={association}
            data-filtered={Boolean(association)}
            onChange={(event) => setAssociation(event.target.value)}
          >
            <option value="">Semua aktivitas</option>
            <option value={LINKED}>Dengan insiden</option>
            <option value={UNLINKED}>Tanpa insiden</option>
            {[...incidents.values()].map((incident) => (
              <option key={incident.id} value={incident.id}>
                {incident.code ?? incident.id}
                {incident.title ? " · " + incident.title : ""}
              </option>
            ))}
          </select>
        </label>
        {hasFilters && (
          <button className="ledger-button" type="button" onClick={clearFilters}>
            Hapus filter
          </button>
        )}
      </section>
      {loading ? (
        <LoadingSkeleton label="Memuat riwayat aktivitas" />
      ) : error ? (
        <AlertBanner
          action={
            <button className="ledger-button" type="button" onClick={refresh}>
              Coba lagi
            </button>
          }
        >
          {error}
        </AlertBanner>
      ) : events.length === 0 ? (
        <EmptyState
          title={
            term
              ? "Tidak ada hasil pencarian"
              : hasFilters
                ? "Tidak ada aktivitas yang cocok dengan filter"
                : "Belum ada aktivitas"
          }
        >
          {hasFilters ? (
            <button type="button" className="ledger-button mt-2" onClick={clearFilters}>
              Hapus pencarian dan filter
            </button>
          ) : (
            "Tindakan tim akan muncul di sini."
          )}
        </EmptyState>
      ) : (
        <div className="ledger-workspace" data-inspecting={Boolean(selected)}>
          <section className="ledger-events" aria-labelledby="ledger-events-title">
            <div className="ledger-list-heading">
              <h2 id="ledger-events-title" data-scroll-reveal="rise">Catatan aktivitas</h2>
              <p role="status">
                {events.length} dari {loaded.length} aktivitas dimuat
              </p>
            </div>
            <div className="ledger-columns" aria-hidden="true">
              <span>Aktivitas</span>
              <span>Pengguna</span>
              <span>Insiden</span>
              <span>Waktu</span>
            </div>
            <ol className="ledger-rows" role="list">
              {events.map((event) => {
                const { icon: Icon, tone } = eventIcon(event.action);
                const severity = eventSeverity(event);
                const isSelected = activeId === event.id;
                return (
                  <li key={event.id} className="ledger-row" data-selected={isSelected}>
                    <button
                      id={"audit-event-" + event.id}
                      type="button"
                      className="ledger-select"
                      aria-expanded={isSelected}
                      aria-controls={isSelected ? "audit-event-inspector" : undefined}
                      onClick={() => (isSelected ? closeInspector() : setSelectedId(event.id))}
                    >
                      <span className="ledger-event-icon" data-tone={tone}>
                        <Icon size={15} aria-hidden="true" />
                      </span>
                      <span>
                        <strong>{eventLabel(event.action)}</strong>
                        <code>
                          {event.action}
                          {severity ? " · " + severity : ""}
                        </code>
                      </span>
                      <ChevronRight size={14} className="ledger-chevron" aria-hidden="true" />
                    </button>
                    <span className="ledger-actor">
                      <strong>{actorLabel(event)}</strong>
                      <small>{event.actorRole ? roleLabel(event.actorRole) : "Peran tidak diketahui"}</small>
                    </span>
                    <span className="ledger-incident">
                      {event.incidentId ? (
                        <Link
                          className="ledger-reference"
                          href={"/incidents/" + event.incidentId}
                        >
                          {event.incidentCode ?? "Insiden terkait"}
                          <ArrowUpRight size={12} aria-hidden="true" />
                        </Link>
                      ) : (
                        "Tanpa insiden"
                      )}
                    </span>
                    <time dateTime={new Date(event.createdAt).toJSON() ?? undefined}>
                      {formatTimestamp(event.createdAt)}
                    </time>
                  </li>
                );
              })}
            </ol>
          </section>
          {selected && (
            <EventInspector
              key={selected.id}
              event={selected}
              onClose={closeInspector}
              titleRef={heading}
            />
          )}
        </div>
      )}
    </div>
  );
}

export default function AuditLogsPage() {
  return (
    <WorkspaceShell>
      <AuditLedgerContent />
    </WorkspaceShell>
  );
}
