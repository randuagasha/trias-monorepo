"use client";

import { AlertBanner } from "@/components/ui/alert-banner";
import { LoadingSkeleton } from "@/components/ui/loading-skeleton";
import { ServiceDistribution } from "@/components/services/service-distribution";
import { ServiceForm } from "@/components/services/service-form";
import { ServiceInspector } from "@/components/services/service-inspector";
import { ServiceRow } from "@/components/services/service-row";
import {
  isActiveIncident,
  useRegistryContext,
  type ServiceIncident,
} from "@/components/services/registry-context";
import {
  SERVICE_HEALTH_LABEL,
  SERVICE_PRIORITIES,
  type ServiceFields,
  type ServiceHealthStatus,
  type ServiceItem,
} from "@/components/services/types";
import { useEffect, useRef, useState } from "react";
import { AlertCircle, Check, Lock, Network, Plus, RefreshCw, Search, X } from "lucide-react";
import Link from "next/link";
import type { IncidentSeverity } from "@/lib/incident-ui";
import { WorkspaceShell, useWorkspaceAuth } from "@/components/workspace/workspace-shell";
import { api } from "@/lib/api-client";
import { extractApiError, getAuthHeaders } from "@/lib/auth";

interface NoticeBanner {
  tone: "success" | "error";
  message: string;
}

function ServicesRegistryContent() {
  const { user, demoResetVersion } = useWorkspaceAuth();
  const isTechLead = user.role === "TECH_LEAD";

  const [items, setItems] = useState<ServiceItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);
  const { incidents, runbooks } = useRegistryContext(`${demoResetVersion}:${reloadTick}`);
  const [notice, setNotice] = useState<NoticeBanner | null>(null);
  const [search, setSearch] = useState("");
  const [health, setHealth] = useState<"" | ServiceHealthStatus>("");
  const [priority, setPriority] = useState<"" | IncidentSeverity>("");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const [createFormVersion, setCreateFormVersion] = useState(0);
  const [createOpen, setCreateOpen] = useState(false);
  const [isCreating, setIsCreating] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [isSavingEdit, setIsSavingEdit] = useState(false);

  useEffect(() => {
    let active = true;

    async function fetchServices() {
      try {
        const response = await api.api.services.get({
          headers: getAuthHeaders(),
        });
        if (!active) return;

        if (response.error || !response.data?.items) {
          setLoadError(extractApiError(response.error, "Registry layanan tidak dapat dimuat."));
          return;
        }

        setLoadError(null);
        setItems(response.data.items);
      } catch {
        if (active) {
          setLoadError("Server TRIASE tidak dapat dihubungi.");
        }
      } finally {
        if (active) {
          setIsLoading(false);
        }
      }
    }

    void fetchServices();
    return () => {
      active = false;
    };
  }, [demoResetVersion, reloadTick]);

  const handleRefresh = () => {
    setIsLoading(true);
    setLoadError(null);
    setReloadTick((prev) => prev + 1);
  };

  const handleCreateSubmit = async (fields: ServiceFields, trimmedSlug: string) => {
    if (!isTechLead || isCreating) return;

    const {
      name: trimmedName,
      endpointPath: trimmedEndpoint,
      description: trimmedDesc,
    } = fields;

    if (trimmedSlug.length < 2) {
      setNotice({ tone: "error", message: "Slug layanan harus berisi minimal 2 karakter." });
      return;
    }
    if (trimmedName.length < 2) {
      setNotice({ tone: "error", message: "Nama layanan harus berisi minimal 2 karakter." });
      return;
    }
    if (!trimmedEndpoint) {
      setNotice({ tone: "error", message: "Isi alamat endpoint." });
      return;
    }
    if (trimmedDesc.length < 2) {
      setNotice({
        tone: "error",
        message: "Deskripsi harus berisi minimal 2 karakter.",
      });
      return;
    }

    setIsCreating(true);
    setNotice(null);

    try {
      const response = await api.api.services.post(
        {
          slug: trimmedSlug,
          ...fields,
        },
        { headers: getAuthHeaders() },
      );

      if (response.status === 409) {
        setNotice({
          tone: "error",
          message: extractApiError(response.error, `Slug "${trimmedSlug}" sudah terdaftar.`),
        });
        return;
      }

      if (response.error || !response.data?.item) {
        setNotice({
          tone: "error",
          message: extractApiError(response.error, "Layanan tidak dapat ditambahkan."),
        });
        return;
      }

      setCreateFormVersion((version) => version + 1);
      setCreateOpen(false);
      setNotice({
        tone: "success",
        message: `Layanan "${response.data.item.name}" (${response.data.item.slug}) ditambahkan ke registry.`,
      });
      setReloadTick((prev) => prev + 1);
    } catch {
      setNotice({
        tone: "error",
        message: "Server tidak dapat dihubungi untuk menambah layanan.",
      });
    } finally {
      setIsCreating(false);
    }
  };

  const startEditing = (item: ServiceItem) => {
    setEditingId(item.id);
    setNotice(null);
  };

  const handleEditSubmit = async (fields: ServiceFields, serviceId: string) => {
    if (!isTechLead || isSavingEdit) return;

    const {
      name: trimmedName,
      endpointPath: trimmedEndpoint,
      description: trimmedDesc,
    } = fields;

    if (trimmedName.length < 2 || !trimmedEndpoint || trimmedDesc.length < 2) {
      setNotice({
        tone: "error",
        message: "Isi nama dan deskripsi dengan minimal 2 karakter serta alamat endpoint.",
      });
      return;
    }

    setIsSavingEdit(true);
    setNotice(null);

    try {
      const response = await api.api
        .services({ id: serviceId })
        .patch(fields, { headers: getAuthHeaders() });

      if (response.error || !response.data?.item) {
        setNotice({
          tone: "error",
          message: extractApiError(response.error, "Layanan tidak dapat diperbarui."),
        });
        return;
      }

      setEditingId(null);
      setNotice({
        tone: "success",
        message: `Layanan "${response.data.item.name}" diperbarui.`,
      });
      setReloadTick((prev) => prev + 1);
    } catch {
      setNotice({
        tone: "error",
        message: "Server tidak dapat dihubungi untuk memperbarui layanan.",
      });
    } finally {
      setIsSavingEdit(false);
    }
  };

  const query = search.trim().toLocaleLowerCase("id");
  const hasFilters = Boolean(query || health || priority);
  const visibleItems = items.filter(
    (item) =>
      (!health || item.healthStatus === health) &&
      (!priority || item.criticality === priority) &&
      [item.name, item.slug, item.endpointPath].some((value) =>
        value.toLocaleLowerCase("id").includes(query),
      ),
  );
  const byService = new Map<string, ServiceIncident[]>();
  for (const incident of incidents ?? []) {
    if (!incident.serviceId) continue;
    const matched = byService.get(incident.serviceId);
    if (matched) matched.push(incident);
    else byService.set(incident.serviceId, [incident]);
  }

  const selectedService = items.find((item) => item.id === selectedId);
  const isEditingSelected =
    isTechLead && Boolean(selectedService && editingId === selectedService.id);
  const countsPending = isLoading || (loadError !== null && items.length === 0);
  const createTrigger = useRef<HTMLButtonElement>(null);
  const createPanel = useRef<HTMLElement>(null);
  const inspector = useRef<HTMLElement>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  const previousCreateOpen = useRef(false);
  const previousSelection = useRef<string | null>(null);

  useEffect(() => {
    if (createOpen) {
      createPanel.current?.focus();
    } else if (previousCreateOpen.current) {
      createTrigger.current?.focus();
    }
    previousCreateOpen.current = createOpen;
  }, [createOpen]);

  useEffect(() => {
    if (selectedId) {
      const panel = inspector.current;
      if (panel) {
        panel.focus({ preventScroll: true });
        const { top } = panel.getBoundingClientRect();
        if (top < 0 || top > window.innerHeight - 64) panel.scrollIntoView({ block: "start" });
      }
    } else if (previousSelection.current) {
      (
        document.getElementById(`atlas-service-${previousSelection.current}`) ??
        searchInput.current
      )?.focus();
    }
    previousSelection.current = selectedId;
  }, [selectedId, editingId]);

  const selectService = (id: string | null) => {
    if (isSavingEdit) return;
    setEditingId(null);
    setSelectedId(id);
  };

  const clearFilters = () => {
    setSearch("");
    setHealth("");
    setPriority("");
  };

  return (
    <div className="service-atlas">
      <header className="atlas-masthead">
        <div className="atlas-intro" data-scroll-reveal="rise">
          <h1>Services</h1>
          <p>
            Temukan layanan terdaftar dan tinjau kesehatan, endpoint, serta insiden terkait.
          </p>
        </div>
        <div className="atlas-actions">
          <Link href="/topology" className="atlas-button">
            <Network size={15} aria-hidden="true" /> Buka Topology
          </Link>
          <button
            type="button"
            onClick={handleRefresh}
            disabled={isLoading}
            className="atlas-button"
          >
            <RefreshCw
              size={15}
              className={isLoading ? "motion-safe:animate-spin" : ""}
              aria-hidden="true"
            />
            Muat ulang
          </button>
          {isTechLead && (
            <button
              ref={createTrigger}
              type="button"
              disabled={isCreating}
              onClick={() => {
                setCreateOpen((prev) => !prev);
                setNotice(null);
              }}
              aria-expanded={createOpen}
              aria-controls="atlas-create"
              className="atlas-button atlas-button-primary"
            >
              {createOpen ? (
                <X size={15} aria-hidden="true" />
              ) : (
                <Plus size={15} aria-hidden="true" />
              )}
              {createOpen ? "Tutup formulir" : "Tambah layanan"}
            </button>
          )}
        </div>
      </header>

      <ServiceDistribution
        services={items}
        pending={countsPending}
        associated={
          incidents ? items.filter((item) => byService.has(item.id)).length : undefined
        }
      />

      {!isTechLead && (
        <p className="atlas-readonly">
          <Lock size={13} aria-hidden="true" />
          Akses baca · Perubahan registry memerlukan peran Tech Lead.
        </p>
      )}

      {incidents === null && items.length > 0 && (
        <p className="atlas-readonly" role="status">
          <AlertCircle size={13} aria-hidden="true" /> Data insiden tidak dapat dimuat. Layanan
          tetap tersedia untuk ditinjau.
        </p>
      )}

      {notice && (
        <div
          role={notice.tone === "error" ? "alert" : "status"}
          className="atlas-notice"
          data-tone={notice.tone}
        >
          {notice.tone === "success" ? (
            <Check size={16} aria-hidden="true" />
          ) : (
            <AlertCircle size={16} aria-hidden="true" />
          )}
          <p>{notice.message}</p>
          <button
            type="button"
            onClick={() => setNotice(null)}
            aria-label="Tutup pemberitahuan"
            className="atlas-icon-button"
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>
      )}

      {isTechLead && (
        <section
          id="atlas-create"
          ref={createPanel}
          tabIndex={-1}
          aria-label="Tambah layanan"
          hidden={!createOpen}
          className="atlas-editor atlas-create"
        >
          <ServiceForm
            key={createFormVersion}
            busy={isCreating}
            onSave={handleCreateSubmit}
            onCancel={() => {
              setCreateOpen(false);
              setNotice(null);
            }}
          />
        </section>
      )}

      <section className="atlas-filters" aria-label="Filter registry layanan">
        <label className="atlas-filter atlas-search">
          <span>Cari layanan</span>
          <span className="atlas-search-field">
            <Search size={16} aria-hidden="true" />
            <input
              ref={searchInput}
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Nama, slug, atau endpoint"
            />
          </span>
        </label>
        <label className="atlas-filter">
          <span>Kesehatan</span>
          <select
            value={health}
            data-filtered={Boolean(health)}
            onChange={(event) => setHealth(event.target.value as typeof health)}
          >
            <option value="">Semua status</option>
            {Object.entries(SERVICE_HEALTH_LABEL).map(([value, label]) => (
              <option value={value} key={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className="atlas-filter">
          <span>Kritikalitas</span>
          <select
            value={priority}
            data-filtered={Boolean(priority)}
            onChange={(event) => setPriority(event.target.value as typeof priority)}
          >
            <option value="">Semua tingkat</option>
            {SERVICE_PRIORITIES.map((value) => (
              <option key={value}>{value}</option>
            ))}
          </select>
        </label>
        {hasFilters && (
          <button type="button" className="atlas-button" onClick={clearFilters}>
            Reset filter
          </button>
        )}
      </section>

      <div className="atlas-inventory" data-inspecting={Boolean(selectedService)}>
        <section
          className="atlas-register"
          aria-labelledby="atlas-register-title"
          aria-busy={isLoading}
        >
          <div className="atlas-register-heading">
            <h2 id="atlas-register-title" data-scroll-reveal="rise">Registry layanan</h2>
            {!countsPending && (
              <span role="status" className="atlas-kicker">
                {visibleItems.length} dari {items.length} layanan
              </span>
            )}
          </div>

          {loadError && (
            <AlertBanner
              action={
                <button type="button" onClick={handleRefresh} className="atlas-button">
                  Coba lagi
                </button>
              }
            >
              {loadError}
              {items.length > 0 ? " Daftar menampilkan hasil pemuatan sebelumnya." : ""}
            </AlertBanner>
          )}

          {isLoading ? (
            <div className="atlas-loading">
              <LoadingSkeleton label="Memuat register layanan" />
            </div>
          ) : items.length === 0 ? (
            !loadError && (
              <div className="atlas-empty">
                <p>Belum ada layanan terdaftar.</p>
                {isTechLead && <p>Gunakan Tambah layanan untuk membuat entri pertama.</p>}
              </div>
            )
          ) : visibleItems.length === 0 ? (
            <div className="atlas-empty">
              <p>Tidak ada layanan yang cocok.</p>
              <p>Ubah kata kunci atau kosongkan filter untuk memperluas hasil.</p>
              <button type="button" className="atlas-button" onClick={clearFilters}>
                Reset pencarian dan filter
              </button>
            </div>
          ) : (
            <>
              <div className="atlas-register-columns" aria-hidden="true">
                <span>Layanan</span>
                <span>Kesehatan / P</span>
                <span>Endpoint / Pembaruan</span>
                <span>Insiden</span>
              </div>
              <ul className="atlas-rows" role="list">
                {visibleItems.map((service) => {
                  const related = byService.get(service.id) ?? [];
                  return (
                    <ServiceRow
                      key={service.id}
                      service={service}
                      incidentCount={incidents ? related.length : undefined}
                      activeCount={
                        incidents ? related.filter(isActiveIncident).length : undefined
                      }
                      selected={selectedId === service.id}
                      onSelect={() =>
                        selectService(selectedId === service.id ? null : service.id)
                      }
                    />
                  );
                })}
              </ul>
            </>
          )}
        </section>

        {selectedService && (
          <aside
            id="atlas-service-inspector"
            ref={inspector}
            tabIndex={-1}
            aria-label={isEditingSelected ? "Editor layanan" : "Detail layanan"}
            className="atlas-editor atlas-inspector"
          >
            {isEditingSelected ? (
              <ServiceForm
                key={selectedService.id}
                service={selectedService}
                busy={isSavingEdit}
                onSave={(fields) => handleEditSubmit(fields, selectedService.id)}
                onCancel={() => {
                  setEditingId(null);
                  setNotice(null);
                }}
              />
            ) : (
              <ServiceInspector
                service={selectedService}
                incidents={incidents ? (byService.get(selectedService.id) ?? []) : incidents}
                runbooks={
                  runbooks?.filter((runbook) => runbook.serviceId === selectedService.id) ??
                  runbooks
                }
                onClose={() => selectService(null)}
                onEdit={isTechLead ? () => startEditing(selectedService) : undefined}
              />
            )}
          </aside>
        )}
      </div>
    </div>
  );
}

export default function ServicesPage() {
  return (
    <WorkspaceShell>
      <ServicesRegistryContent />
    </WorkspaceShell>
  );
}
