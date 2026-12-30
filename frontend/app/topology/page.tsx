"use client";

import { useMemo, useState } from "react";
import { RefreshCw, Search, SlidersHorizontal } from "lucide-react";
import { AlertBanner } from "@/components/ui/alert-banner";
import { EmptyState } from "@/components/ui/empty-state";
import { LoadingSkeleton } from "@/components/ui/loading-skeleton";
import { WorkspaceShell, useWorkspaceAuth } from "@/components/workspace/workspace-shell";
import { TopologyMap } from "@/components/topology/topology-map";
import { TopologyInspector } from "@/components/topology/topology-inspector";
import { TopologyResourcePanel } from "@/components/topology/topology-resource-panel";
import {
  DEFAULT_FILTERS,
  HEALTH_LABEL,
  INCIDENT_STATUS_LABEL,
  filterTopology,
  useTopologyData,
  type TopologyFilters,
  type TopologySelection,
} from "@/components/topology/topology-data";
import type { ServiceItem } from "@/components/services/types";

function FilterSelect<T extends string>({
  label,
  value,
  options,
  disabled,
  onChange,
}: {
  label: string;
  value: "" | T;
  options: Record<T, string>;
  disabled?: boolean;
  onChange: (value: "" | T) => void;
}) {
  return (
    <label className="topology-filter">
      <span>{label}</span>
      <select
        value={value}
        disabled={disabled}
        data-filtered={Boolean(value)}
        onChange={(event) => onChange(event.target.value as "" | T)}
      >
        <option value="">Semua</option>
        {Object.entries(options).map(([key, label]) => (
          <option key={key} value={key}>
            {String(label)}
          </option>
        ))}
      </select>
    </label>
  );
}

const priorities = { P0: "P0", P1: "P1", P2: "P2", P3: "P3" } as const;
const associationOptions = { with: "Ada insiden", without: "Tanpa insiden" } as const;
const EMPTY_SERVICES: ServiceItem[] = [];

function TopologyContent() {
  const { user, demoResetVersion } = useWorkspaceAuth();
  const [revision, setRevision] = useState(0);
  const [filters, setFilters] = useState<TopologyFilters>(DEFAULT_FILTERS);
  const [selection, setSelection] = useState<TopologySelection | null>(null);
  const [category, setCategory] = useState<"service" | "incident" | null>(null);
  const [resourcesOpen, setResourcesOpen] = useState(true);
  const [inspectorOpen, setInspectorOpen] = useState(true);
  const { services, incidents, runbooks, updates } = useTopologyData(
    user.projectId,
    `${demoResetVersion}:${revision}`,
  );
  const serviceItems = services.state === "ready" ? services.items : EMPTY_SERVICES;
  const incidentItems = incidents.state === "ready" ? incidents.items : undefined;
  const appliedFilters = useMemo(
    () => ({
      ...filters,
      ...(services.state !== "ready" && {
        health: "" as const,
        criticality: "" as const,
        association: "" as const,
      }),
      ...(incidents.state !== "ready" && {
        severity: "" as const,
        status: "" as const,
        association: "" as const,
      }),
    }),
    [filters, services.state, incidents.state],
  );
  const { groups, unplaced } = useMemo(
    () => filterTopology(serviceItems, incidentItems, appliedFilters),
    [serviceItems, incidentItems, appliedFilters],
  );
  const layoutGroups = useMemo(
    () => filterTopology(serviceItems, incidentItems, DEFAULT_FILTERS).groups,
    [serviceItems, incidentItems],
  );
  const visibleIncidents = [...groups.flatMap((group) => group.incidents), ...unplaced];
  const activeCategory = category ?? (!groups.length && unplaced.length ? "incident" : null);
  const selectedGroup =
    selection?.kind === "service"
      ? groups.find(({ service }) => service.id === selection.id)
      : undefined;
  const selectedIncident =
    selection?.kind === "incident"
      ? visibleIncidents.find(({ id }) => id === selection.id)
      : undefined;
  const effectiveSelection = selectedGroup || selectedIncident ? selection : null;
  const affectedService = groups.find(
    ({ service }) => service.id === selectedIncident?.serviceId,
  )?.service;
  const hasFilters = Object.entries(filters).some(([key, value]) =>
    key === "search" ? value.trim() : value,
  );
  const isLoading = services.state === "loading" || incidents.state === "loading";
  const activeCount = visibleIncidents.filter(
    ({ status }) => status !== "RESOLVED" && status !== "REJECTED",
  ).length;
  const linkedCount = groups.filter((group) => group.incidents.length > 0).length;
  const healthCounts = groups.reduce(
    (counts, { service }) => {
      counts[service.healthStatus] += 1;
      return counts;
    },
    { OPERATIONAL: 0, DEGRADED: 0, OUTAGE: 0 },
  );

  const relatedRunbooks =
    runbooks.state === "ready"
      ? runbooks.items.filter(
          (runbook) =>
            (selectedGroup && runbook.serviceId === selectedGroup.service.id) ||
            (selectedIncident && runbook.sourceIncidentId === selectedIncident.id),
        )
      : [];
  const relatedUpdates =
    updates.state === "ready"
      ? updates.items.filter(
          (update) =>
            (selectedGroup && update.serviceId === selectedGroup.service.id) ||
            (selectedIncident && update.incidentId === selectedIncident.id),
        )
      : [];

  const refresh = () => setRevision((current) => current + 1);
  const setFilter = <K extends keyof TopologyFilters>(key: K, value: TopologyFilters[K]) =>
    setFilters((current) => ({ ...current, [key]: value }));
  const selectNode = (next: TopologySelection) => {
    setSelection(next);
    setInspectorOpen(true);
  };
  const clearSelection = () => setSelection(null);

  return (
    <div
      className="topology-workspace"
      onKeyDown={(event) => {
        if (
          event.key === "Escape" &&
          !(event.target instanceof HTMLInputElement) &&
          !(event.target instanceof HTMLSelectElement)
        )
          setSelection(null);
      }}
    >
      <header className="topology-header">
        <div data-scroll-reveal="rise">
          <h1>Peta Layanan</h1>
          <p>Lihat layanan mana yang saling terhubung dan insiden yang berdampak pada masing-masing layanan.</p>
        </div>
        <button type="button" className="topology-action" onClick={refresh} disabled={isLoading}>
          <RefreshCw
            size={16}
            className={isLoading ? "topology-refreshing" : undefined}
            aria-hidden="true"
          />
          Muat ulang
        </button>
      </header>

      <dl
        className="topology-summary"
        data-scroll-stagger
        aria-label={hasFilters ? "Ringkasan hasil filter" : "Ringkasan peta"}
      >
        <div data-scroll-reveal="rise">
          <dt>{hasFilters ? "Layanan pada hasil" : "Layanan terdaftar"}</dt>
          <dd>{services.state === "ready" ? groups.length : "—"}</dd>
        </div>
        <div className="topology-health-summary" data-scroll-reveal="rise">
          <dt>Kesehatan layanan</dt>
          <dd>
            {Object.entries(HEALTH_LABEL).map(([state, label]) => (
              <span key={state} data-health={state}>
                <strong>
                  {services.state === "ready"
                    ? healthCounts[state as keyof typeof healthCounts]
                    : "—"}
                </strong>{" "}
                {label}
              </span>
            ))}
          </dd>
        </div>
        <div data-scroll-reveal="rise">
          <dt>Insiden aktif</dt>
          <dd>{incidents.state === "ready" ? activeCount : "—"}</dd>
        </div>
        <div data-scroll-reveal="rise">
          <dt>Layanan dengan insiden</dt>
          <dd>{services.state === "ready" && incidents.state === "ready" ? linkedCount : "—"}</dd>
        </div>
      </dl>

      <section className="topology-filters" aria-label="Pencarian dan filter peta">
        <label className="topology-filter topology-search">
          <span>Cari layanan atau insiden</span>
          <span className="topology-search-input">
            <Search size={17} aria-hidden="true" />
            <input
              type="search"
              placeholder="Layanan atau kode"
              value={filters.search}
              onChange={(event) => setFilter("search", event.target.value)}
            />
          </span>
        </label>
        <details className="topology-filter-disclosure">
          <summary className="topology-action">
            <SlidersHorizontal size={15} aria-hidden="true" />
            Filter{hasFilters && <span className="topology-filter-active">Aktif</span>}
          </summary>
          <div className="topology-filter-fields">
            <FilterSelect
              label="Kesehatan"
              value={appliedFilters.health}
              options={HEALTH_LABEL}
              disabled={services.state !== "ready"}
              onChange={(value) => setFilter("health", value)}
            />
            <FilterSelect
              label="Prioritas layanan"
              value={appliedFilters.criticality}
              options={priorities}
              disabled={services.state !== "ready"}
              onChange={(value) => setFilter("criticality", value)}
            />
            <FilterSelect
              label="Keparahan insiden"
              value={appliedFilters.severity}
              options={priorities}
              disabled={incidents.state !== "ready"}
              onChange={(value) => setFilter("severity", value)}
            />
            <FilterSelect
              label="Status insiden"
              value={appliedFilters.status}
              options={INCIDENT_STATUS_LABEL}
              disabled={incidents.state !== "ready"}
              onChange={(value) => setFilter("status", value)}
            />
            <FilterSelect
              label="Kaitan insiden"
              value={appliedFilters.association}
              options={associationOptions}
              disabled={services.state !== "ready" || incidents.state !== "ready"}
              onChange={(value) => setFilter("association", value)}
            />
            {hasFilters && (
              <button
                className="topology-action"
                type="button"
                onClick={() => setFilters(DEFAULT_FILTERS)}
              >
                Hapus filter
              </button>
            )}
          </div>
        </details>
      </section>

      {(services.state === "error" || incidents.state === "error") && (
        <AlertBanner
          action={
            <button type="button" className="topology-action" onClick={refresh}>
              Coba lagi
            </button>
          }
        >
          {services.state === "error" && <p>{services.message}</p>}
          {incidents.state === "error" && (
            <p>{incidents.message} Hubungan antarinsiden belum bisa ditampilkan.</p>
          )}
        </AlertBanner>
      )}

      <div
        className="topology-layout"
        data-resources-open={resourcesOpen}
        data-inspector-open={inspectorOpen}
      >
        <TopologyResourcePanel
          groups={groups}
          incidents={visibleIncidents}
          unplaced={unplaced}
          category={activeCategory}
          open={resourcesOpen}
          serviceCount={services.state === "ready" ? groups.length : undefined}
          incidentCount={incidents.state === "ready" ? visibleIncidents.length : undefined}
          onToggle={() => setResourcesOpen((open) => !open)}
          onCategory={(next) => setCategory((current) => (current === next ? null : next))}
          selection={effectiveSelection}
          onSelect={selectNode}
        />
        <div className="topology-map-column">
          <TopologyMap
            groups={groups}
            layoutGroups={layoutGroups}
            selection={effectiveSelection}
            category={activeCategory}
            onSelect={selectNode}
            onClear={clearSelection}
            fallback={
              services.state === "loading" || (isLoading && groups.length === 0) ? (
                <LoadingSkeleton count={3} label="Memuat peta layanan" />
              ) : services.state === "error" ? (
                <EmptyState title="Peta layanan belum tersedia">
                  Muat ulang daftar layanan untuk membuka peta.
                </EmptyState>
              ) : serviceItems.length === 0 ? (
                <EmptyState title="Belum ada layanan terdaftar">
                  Layanan yang sudah terdaftar akan muncul di peta.
                </EmptyState>
              ) : (
                <EmptyState title="Tidak ada layanan yang cocok">
                  {unplaced.length
                    ? "Insiden yang cocok tersedia di panel sumber daya."
                    : "Ubah kata kunci atau hapus filter untuk melihat layanan lain."}
                </EmptyState>
              )
            }
          />
          {effectiveSelection && (
            <a
              className="topology-jump topology-inline-link"
              href="#topology-inspector"
              onClick={() => setInspectorOpen(true)}
            >
              Lihat detail pilihan
            </a>
          )}
        </div>
        <TopologyInspector
          open={inspectorOpen}
          onToggle={() => setInspectorOpen((open) => !open)}
          serviceCount={services.state === "ready" ? groups.length : undefined}
          linkedIncidents={
            incidents.state === "ready" ? visibleIncidents.length - unplaced.length : undefined
          }
          unplacedCount={incidents.state === "ready" ? unplaced.length : undefined}
          selectedGroup={selectedGroup}
          selectedIncident={selectedIncident}
          affectedService={affectedService}
          relatedIncidents={selectedGroup?.incidents ?? []}
          runbooks={relatedRunbooks}
          updates={relatedUpdates}
          contextPending={runbooks.state === "loading" || updates.state === "loading"}
          contextUnavailable={runbooks.state === "error" || updates.state === "error"}
          onSelect={selectNode}
          onClear={clearSelection}
        />
      </div>
    </div>
  );
}

export default function TopologyPage() {
  return (
    <WorkspaceShell>
      <TopologyContent />
    </WorkspaceShell>
  );
}
