"use client";

import { AlertBanner } from "@/components/ui/alert-banner";
import { LoadingSkeleton } from "@/components/ui/loading-skeleton";
import { ServiceDistribution } from "@/components/services/service-distribution";
import { ServiceForm } from "@/components/services/service-form";
import { ServiceRow } from "@/components/services/service-row";
import type { ServiceFields, ServiceItem } from "@/components/services/types";
import { useEffect, useRef, useState } from "react";
import { AlertCircle, Check, Lock, Plus, RefreshCw, X } from "lucide-react";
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
  const [notice, setNotice] = useState<NoticeBanner | null>(null);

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
          setLoadError(
            extractApiError(response.error, "Could not load the service registry."),
          );
          return;
        }

        setLoadError(null);
        setItems(response.data.items as ServiceItem[]);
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

    const { name: trimmedName, endpointPath: trimmedEndpoint, description: trimmedDesc } = fields;

    if (trimmedSlug.length < 2) {
      setNotice({ tone: "error", message: "The service slug must be at least 2 characters." });
      return;
    }
    if (trimmedName.length < 2) {
      setNotice({ tone: "error", message: "The service name must be at least 2 characters." });
      return;
    }
    if (!trimmedEndpoint) {
      setNotice({ tone: "error", message: "Enter an endpoint path." });
      return;
    }
    if (trimmedDesc.length < 2) {
      setNotice({
        tone: "error",
        message: "The description must be at least 2 characters.",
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
          message: extractApiError(
            response.error,
            `A service with slug "${trimmedSlug}" already exists.`,
          ),
        });
        return;
      }

      if (response.error || !response.data?.item) {
        setNotice({
          tone: "error",
          message: extractApiError(
            response.error,
            "Could not add the service.",
          ),
        });
        return;
      }

      setCreateFormVersion((version) => version + 1);
      setCreateOpen(false);
      setNotice({
        tone: "success",
        message: `Service "${response.data.item.name}" (${response.data.item.slug}) was added to the registry.`,
      });
      setReloadTick((prev) => prev + 1);
    } catch {
      setNotice({
        tone: "error",
        message: "Could not reach the server to add the service.",
      });
    } finally {
      setIsCreating(false);
    }
  };

  const startEditing = (item: ServiceItem) => {
    setEditingId(item.id);
    setNotice(null);
  };

  const handleEditSubmit = async (
    fields: ServiceFields,
    serviceId: string,
  ) => {
    if (!isTechLead || isSavingEdit) return;

    const { name: trimmedName, endpointPath: trimmedEndpoint, description: trimmedDesc } = fields;

    if (trimmedName.length < 2 || !trimmedEndpoint || trimmedDesc.length < 2) {
      setNotice({
        tone: "error",
        message: "Enter a name and description of at least 2 characters and an endpoint path.",
      });
      return;
    }

    setIsSavingEdit(true);
    setNotice(null);

    try {
      const response = await api.api.services({ id: serviceId }).patch(
        fields,
        { headers: getAuthHeaders() },
      );

      if (response.error || !response.data?.item) {
        setNotice({
          tone: "error",
          message: extractApiError(
            response.error,
            "Could not update the service.",
          ),
        });
        return;
      }

      setEditingId(null);
      setNotice({
        tone: "success",
        message: `Service "${response.data.item.name}" was updated.`,
      });
      setReloadTick((prev) => prev + 1);
    } catch {
      setNotice({
        tone: "error",
        message: "Could not reach the server to update the service.",
      });
    } finally {
      setIsSavingEdit(false);
    }
  };

  const p0Count = items.filter((item) => item.criticality === "P0").length;
  const degradedOrOutageCount = items.filter(
    (item) => item.healthStatus !== "OPERATIONAL",
  ).length;

  const selectedService = isTechLead && !isLoading
    ? items.find((item) => item.id === editingId)
    : undefined;
  const countsPending = isLoading || (loadError !== null && items.length === 0);
  const createTrigger = useRef<HTMLButtonElement>(null);
  const createPanel = useRef<HTMLElement>(null);
  const inspector = useRef<HTMLElement>(null);
  const previousCreateOpen = useRef(false);
  const previousEdit = useRef<string | null>(null);

  useEffect(() => {
    if (createOpen) {
      createPanel.current?.focus();
    } else if (previousCreateOpen.current) {
      createTrigger.current?.focus();
    }
    previousCreateOpen.current = createOpen;
  }, [createOpen]);

  useEffect(() => {
    if (editingId) {
      inspector.current?.focus();
    } else if (previousEdit.current) {
      document.getElementById(`atlas-edit-${previousEdit.current}`)?.focus();
    }
    previousEdit.current = editingId;
  }, [editingId]);

  return (
    <div className="service-atlas">
      <header className="atlas-masthead">
        <div className="atlas-intro">
          <h1>Service Atlas <span>/ 02</span></h1>
          <p>Inventaris layanan produksi untuk meninjau kritikalitas, kesehatan, dan endpoint saat investigasi.</p>
          <div className="atlas-actions">
            <button type="button" onClick={handleRefresh} disabled={isLoading} className="atlas-button">
              <RefreshCw size={15} className={isLoading ? "motion-safe:animate-spin" : ""} aria-hidden="true" />
              Muat ulang
            </button>
            {isTechLead && (
              <button
                ref={createTrigger}
                type="button"
                onClick={() => {
                  setCreateOpen((prev) => !prev);
                  setNotice(null);
                }}
                aria-expanded={createOpen}
                aria-controls="atlas-create"
                className="atlas-button atlas-button-primary"
              >
                {createOpen ? <X size={15} aria-hidden="true" /> : <Plus size={15} aria-hidden="true" />}
                {createOpen ? "Tutup formulir" : "Tambah layanan"}
              </button>
            )}
          </div>
        </div>

        <dl className="atlas-summary" aria-label="Ringkasan inventaris">
          <div className="atlas-total">
            <dt>Total layanan</dt>
            <dd>{countsPending ? "—" : items.length}</dd>
          </div>
          <div>
            <dt>Kritikalitas P0</dt>
            <dd>{countsPending ? "—" : p0Count}</dd>
          </div>
          <div>
            <dt>Mengalami gangguan</dt>
            <dd>{countsPending ? "—" : degradedOrOutageCount}</dd>
          </div>
        </dl>
      </header>

      <ServiceDistribution services={items} pending={countsPending} />

      {!isTechLead && (
        <p className="atlas-notice atlas-readonly">
          <Lock size={15} aria-hidden="true" />
          Mode baca. Hanya Tech Lead yang dapat menambah atau mengedit layanan.
        </p>
      )}

      {notice && (
        <div role={notice.tone === "error" ? "alert" : "status"} className="atlas-notice" data-tone={notice.tone}>
          {notice.tone === "success" ? <Check size={16} aria-hidden="true" /> : <AlertCircle size={16} aria-hidden="true" />}
          <p>{notice.message}</p>
          <button type="button" onClick={() => setNotice(null)} aria-label="Tutup pemberitahuan" className="atlas-icon-button">
            <X size={16} aria-hidden="true" />
          </button>
        </div>
      )}

      {isTechLead && (
        <section id="atlas-create" ref={createPanel} tabIndex={-1} aria-label="Tambah layanan" hidden={!createOpen} className="atlas-editor atlas-create">
          <ServiceForm key={createFormVersion} busy={isCreating} onSave={handleCreateSubmit} onCancel={() => setCreateOpen(false)} />
        </section>
      )}

      <div className="atlas-inventory" data-editing={Boolean(selectedService)}>
        <section className="atlas-register" aria-labelledby="atlas-register-title" aria-busy={isLoading}>
          <div className="atlas-register-heading">
            <h2 id="atlas-register-title">Register layanan</h2>
            {!countsPending && <span className="atlas-kicker">{items.length} entri</span>}
          </div>

          {loadError && (
            <AlertBanner action={
              <button type="button" onClick={handleRefresh} className="atlas-button">
                Coba lagi
              </button>
            }>{loadError}</AlertBanner>
          )}

          {isLoading ? (
            <div className="atlas-loading"><LoadingSkeleton label="Memuat register layanan" /></div>
          ) : items.length === 0 ? (
            !loadError && (
              <div className="atlas-empty">
                <p>Belum ada layanan terdaftar.</p>
                {isTechLead && <p>Gunakan Tambah layanan untuk membuat entri pertama.</p>}
              </div>
            )
          ) : (
            <>
              <div className="atlas-register-columns" aria-hidden="true">
                <span>Indeks</span><span>Identitas layanan</span><span>Status operasional</span>
              </div>
              <ol className="atlas-rows">
                {items.map((service, index) => (
                  <ServiceRow
                    key={service.id}
                    service={service}
                    index={index}
                    isTechLead={isTechLead}
                    selected={editingId === service.id}
                    onEdit={() => startEditing(service)}
                  />
                ))}
              </ol>
            </>
          )}
        </section>

        {selectedService && (
          <aside id="atlas-service-inspector" ref={inspector} tabIndex={-1} aria-label="Editor layanan" className="atlas-editor atlas-inspector">
            <ServiceForm
              key={selectedService.id}
              service={selectedService}
              busy={isSavingEdit}
              onSave={(fields) => handleEditSubmit(fields, selectedService.id)}
              onCancel={() => setEditingId(null)}
            />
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
