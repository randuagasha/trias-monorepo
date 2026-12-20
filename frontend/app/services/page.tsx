"use client";

import { AlertBanner } from "@/components/ui/alert-banner";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { LoadingSkeleton } from "@/components/ui/loading-skeleton";
import { ServiceForm } from "@/components/services/service-form";
import { ServiceRow } from "@/components/services/service-row";
import type { ServiceFields, ServiceItem } from "@/components/services/types";
import { useEffect, useState } from "react";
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

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Service Impact Registry" description="Manage service criticality and health.">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="rounded-none border border-[var(--color-charcoal)] bg-[var(--color-white)] px-2.5 py-1.5 font-mono text-[10px] font-bold uppercase">
            Services: {items.length} · P0: {p0Count} · Disruptions: {degradedOrOutageCount}
          </span>

          <button
            type="button"
            onClick={handleRefresh}
            disabled={isLoading}
            className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-none border border-[var(--color-charcoal)] bg-[var(--color-white)] px-3 font-mono text-[10px] font-bold uppercase tracking-[0.08em] hover:bg-[var(--color-sage)] disabled:cursor-wait disabled:opacity-65"
          >
            <RefreshCw
              size={12}
              className={isLoading ? "animate-spin" : ""}
              aria-hidden="true"
            />
            <span>Refresh</span>
          </button>

          {isTechLead && (
            <button
              type="button"
              onClick={() => {
                setCreateOpen((prev) => !prev);
                setNotice(null);
              }}
              className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-none border border-[var(--color-charcoal)] bg-[var(--color-sage)] px-3.5 font-mono text-[10px] font-extrabold uppercase tracking-[0.08em] transition-colors duration-120 ease-out hover:bg-[var(--color-powder-blue)] motion-reduce:transition-none"
            >
              {createOpen ? (
                <X size={13} aria-hidden="true" />
              ) : (
                <Plus size={13} aria-hidden="true" />
              )}
              <span>{createOpen ? "Close form" : "Add service"}</span>
            </button>
          )}
        </div>
      </PageHeader>

      {!isTechLead && (
        <div className="flex items-center gap-2.5 rounded-none border border-[var(--color-charcoal)] bg-[var(--color-powder-blue)] px-4 py-3 font-mono text-xs font-semibold">
          <Lock size={14} strokeWidth={2.2} className="shrink-0" aria-hidden="true" />
          <span>
            Read-only. Only Tech Leads can add or edit services.
          </span>
        </div>
      )}

      {notice && (
        <div
          role={notice.tone === "error" ? "alert" : "status"}
          className={`flex items-center justify-between gap-3 rounded-none border border-[var(--color-charcoal)] px-4 py-3 font-mono text-xs font-semibold ${
            notice.tone === "success"
              ? "bg-[var(--color-sage)]"
              : "bg-[var(--color-dusty-rose)]"
          }`}
        >
          <div className="flex items-center gap-2">
            {notice.tone === "success" ? (
              <Check size={15} strokeWidth={2.5} aria-hidden="true" />
            ) : (
              <AlertCircle size={15} aria-hidden="true" />
            )}
            <span>{notice.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setNotice(null)}
            aria-label="Dismiss notification"
            className="grid h-6 w-6 cursor-pointer place-items-center rounded-none border border-[var(--color-charcoal)] bg-[var(--color-paper)]"
          >
            <X size={12} />
          </button>
        </div>
      )}

      {isTechLead && (
        <div hidden={!createOpen} className="border border-[var(--color-charcoal)] bg-white p-4 sm:p-5">
          <ServiceForm key={createFormVersion} busy={isCreating} onSave={handleCreateSubmit} onCancel={() => setCreateOpen(false)} />
        </div>
      )}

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
        <EmptyState title="No services registered" />
      ) : (
        <div className="flex flex-col border border-[var(--color-charcoal)] bg-[var(--color-white)]">
          {items.map((service) => (
            <div key={service.id} className="min-w-0 border-b border-[var(--color-charcoal)]/30 p-4 last:border-b-0 sm:p-5">
              {editingId === service.id && isTechLead ? (
                <ServiceForm service={service} busy={isSavingEdit}
                  onSave={(fields) => handleEditSubmit(fields, service.id)}
                  onCancel={() => setEditingId(null)} />
              ) : (
                <ServiceRow service={service} isTechLead={isTechLead} onEdit={() => startEditing(service)} />
              )}
            </div>
          ))}
        </div>
      )}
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
