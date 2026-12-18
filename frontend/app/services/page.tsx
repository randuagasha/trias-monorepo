"use client";

import { useEffect, useState, type FormEvent } from "react";
import {
  AlertCircle,
  AlertTriangle,
  Check,
  CheckCircle2,
  Clock,
  Loader2,
  Lock,
  Pencil,
  Plus,
  RefreshCw,
  Save,
  Server,
  X,
} from "lucide-react";
import {
  WorkspaceShell,
  useWorkspaceAuth,
} from "@/components/workspace/workspace-shell";
import { api } from "@/lib/api-client";
import { extractApiError, getAuthHeaders } from "@/lib/auth";
import {
  SEVERITY_BADGE_CLASS,
  formatTimestamp,
  type IncidentSeverity,
} from "@/lib/incident-ui";

type ServiceHealthStatus = "OPERATIONAL" | "DEGRADED" | "OUTAGE";

interface ServiceItem {
  id: string;
  slug: string;
  name: string;
  endpointPath: string;
  criticality: IncidentSeverity;
  healthStatus: ServiceHealthStatus;
  description: string;
  updatedAt: string | Date;
}

const HEALTH_BADGE_CLASS: Record<ServiceHealthStatus, string> = {
  OPERATIONAL: "bg-[var(--color-sage)] text-[var(--color-charcoal)]",
  DEGRADED: "bg-[var(--color-powder-blue)] text-[var(--color-charcoal)]",
  OUTAGE: "bg-[var(--color-dusty-rose)] text-[var(--color-charcoal)]",
};

const CRITICALITIES: IncidentSeverity[] = ["P0", "P1", "P2", "P3"];
const HEALTH_STATUSES: ServiceHealthStatus[] = [
  "OPERATIONAL",
  "DEGRADED",
  "OUTAGE",
];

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

  const [createOpen, setCreateOpen] = useState(false);
  const [newSlug, setNewSlug] = useState("");
  const [newName, setNewName] = useState("");
  const [newEndpointPath, setNewEndpointPath] = useState("");
  const [newCriticality, setNewCriticality] = useState<IncidentSeverity>("P1");
  const [newHealthStatus, setNewHealthStatus] =
    useState<ServiceHealthStatus>("OPERATIONAL");
  const [newDescription, setNewDescription] = useState("");
  const [isCreating, setIsCreating] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editEndpointPath, setEditEndpointPath] = useState("");
  const [editCriticality, setEditCriticality] =
    useState<IncidentSeverity>("P1");
  const [editHealthStatus, setEditHealthStatus] =
    useState<ServiceHealthStatus>("OPERATIONAL");
  const [editDescription, setEditDescription] = useState("");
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
            extractApiError(response.error, "Gagal memuat registri layanan."),
          );
          return;
        }

        setLoadError(null);
        setItems(response.data.items as ServiceItem[]);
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

  const handleCreateSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!isTechLead || isCreating) return;

    const trimmedSlug = newSlug.trim().toLowerCase();
    const trimmedName = newName.trim();
    const trimmedEndpoint = newEndpointPath.trim();
    const trimmedDesc = newDescription.trim();

    if (trimmedSlug.length < 2) {
      setNotice({ tone: "error", message: "Slug layanan minimal 2 karakter." });
      return;
    }
    if (trimmedName.length < 2) {
      setNotice({ tone: "error", message: "Nama layanan minimal 2 karakter." });
      return;
    }
    if (!trimmedEndpoint) {
      setNotice({ tone: "error", message: "Endpoint path wajib diisi." });
      return;
    }
    if (trimmedDesc.length < 2) {
      setNotice({
        tone: "error",
        message: "Deskripsi layanan minimal 2 karakter.",
      });
      return;
    }

    setIsCreating(true);
    setNotice(null);

    try {
      const response = await api.api.services.post(
        {
          slug: trimmedSlug,
          name: trimmedName,
          endpointPath: trimmedEndpoint,
          criticality: newCriticality,
          healthStatus: newHealthStatus,
          description: trimmedDesc,
        },
        { headers: getAuthHeaders() },
      );

      if (response.status === 409) {
        setNotice({
          tone: "error",
          message: extractApiError(
            response.error,
            `Layanan dengan slug "${trimmedSlug}" sudah terdaftar.`,
          ),
        });
        return;
      }

      if (response.error || !response.data?.item) {
        setNotice({
          tone: "error",
          message: extractApiError(
            response.error,
            "Gagal menambahkan layanan baru.",
          ),
        });
        return;
      }

      setNewSlug("");
      setNewName("");
      setNewEndpointPath("");
      setNewCriticality("P1");
      setNewHealthStatus("OPERATIONAL");
      setNewDescription("");
      setCreateOpen(false);
      setNotice({
        tone: "success",
        message: `Layanan "${response.data.item.name}" (${response.data.item.slug}) berhasil ditambahkan ke registri.`,
      });
      setReloadTick((prev) => prev + 1);
    } catch {
      setNotice({
        tone: "error",
        message: "Gagal menghubungi server saat menambah layanan.",
      });
    } finally {
      setIsCreating(false);
    }
  };

  const startEditing = (item: ServiceItem) => {
    setEditingId(item.id);
    setEditName(item.name);
    setEditEndpointPath(item.endpointPath);
    setEditCriticality(item.criticality);
    setEditHealthStatus(item.healthStatus);
    setEditDescription(item.description);
    setNotice(null);
  };

  const handleEditSubmit = async (
    event: FormEvent<HTMLFormElement>,
    serviceId: string,
  ) => {
    event.preventDefault();
    if (!isTechLead || isSavingEdit) return;

    const trimmedName = editName.trim();
    const trimmedEndpoint = editEndpointPath.trim();
    const trimmedDesc = editDescription.trim();

    if (trimmedName.length < 2 || !trimmedEndpoint || trimmedDesc.length < 2) {
      setNotice({
        tone: "error",
        message: "Nama, endpoint path, dan deskripsi layanan wajib diisi valid.",
      });
      return;
    }

    setIsSavingEdit(true);
    setNotice(null);

    try {
      const response = await api.api.services({ id: serviceId }).patch(
        {
          name: trimmedName,
          endpointPath: trimmedEndpoint,
          criticality: editCriticality,
          healthStatus: editHealthStatus,
          description: trimmedDesc,
        },
        { headers: getAuthHeaders() },
      );

      if (response.error || !response.data?.item) {
        setNotice({
          tone: "error",
          message: extractApiError(
            response.error,
            "Gagal memperbarui konfigurasi layanan.",
          ),
        });
        return;
      }

      setEditingId(null);
      setNotice({
        tone: "success",
        message: `Layanan "${response.data.item.name}" berhasil diperbarui.`,
      });
      setReloadTick((prev) => prev + 1);
    } catch {
      setNotice({
        tone: "error",
        message: "Gagal menghubungi server saat memperbarui layanan.",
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
    <div className="flex flex-col gap-6">
      <section className="flex flex-wrap items-end justify-between gap-4 border-b-2 border-[var(--color-charcoal)] pb-6">
        <div>
          <p className="mb-2 inline-flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--color-muted-on-light)]">
            <span className="h-px w-6 bg-[var(--color-charcoal)]" aria-hidden="true" />
            <span>TECHNICAL REGISTRY // 02</span>
          </p>
          <h1 className="m-0 font-sans text-[clamp(32px,4vw,52px)] font-[850] uppercase leading-[0.95] tracking-[-0.045em]">
            Service Impact Registry
          </h1>
          <p className="mt-2.5 max-w-2xl font-mono text-xs leading-relaxed text-[var(--color-muted-on-light)]">
            Peta kritikalitas bisnis (`P0`–`P3`) dan kesehatan setiap layanan produksi yang menjadi acuan AI Agent saat menentukan prioritas insiden.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <span className="rounded-none border border-[var(--color-charcoal)] bg-[var(--color-white)] px-2.5 py-1.5 font-mono text-[10px] font-bold uppercase">
            Layanan: {items.length} · P0: {p0Count} · Gangguan: {degradedOrOutageCount}
          </span>

          <button
            type="button"
            onClick={handleRefresh}
            disabled={isLoading}
            className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-none border border-[var(--color-charcoal)] bg-[var(--color-white)] px-3 font-mono text-[10px] font-bold uppercase tracking-[0.08em] shadow-[2px_2px_0_var(--color-charcoal)] hover:bg-[var(--color-sage)] disabled:cursor-wait disabled:opacity-65"
          >
            <RefreshCw
              size={12}
              className={isLoading ? "animate-spin" : ""}
              aria-hidden="true"
            />
            <span>Muat Ulang</span>
          </button>

          {isTechLead && (
            <button
              type="button"
              onClick={() => {
                setCreateOpen((prev) => !prev);
                setNotice(null);
              }}
              className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-none border-2 border-[var(--color-charcoal)] bg-[var(--color-sage)] px-3.5 font-mono text-[10px] font-extrabold uppercase tracking-[0.08em] shadow-[3px_3px_0_var(--color-charcoal)] transition-[transform,box-shadow,background-color] duration-120 ease-out hover:-translate-x-px hover:-translate-y-px hover:bg-[var(--color-powder-blue)] hover:shadow-[4px_4px_0_var(--color-charcoal)] motion-reduce:transition-none"
            >
              {createOpen ? (
                <X size={13} aria-hidden="true" />
              ) : (
                <Plus size={13} aria-hidden="true" />
              )}
              <span>{createOpen ? "Tutup Form" : "Tambah Layanan Baru"}</span>
            </button>
          )}
        </div>
      </section>

      {!isTechLead && (
        <div className="flex items-center gap-2.5 rounded-none border border-[var(--color-charcoal)] bg-[var(--color-powder-blue)] px-4 py-3 font-mono text-xs font-semibold shadow-[3px_3px_0_var(--color-charcoal)]">
          <Lock size={14} strokeWidth={2.2} className="shrink-0" aria-hidden="true" />
          <span>
            Mode Baca Saja ({user.role}): penambahan dan pengubahan kritikalitas atau status registri layanan hanya diizinkan untuk role <strong>TECH_LEAD</strong>.
          </span>
        </div>
      )}

      {notice && (
        <div
          role={notice.tone === "error" ? "alert" : "status"}
          className={`flex items-center justify-between gap-3 rounded-none border-2 border-[var(--color-charcoal)] px-4 py-3 font-mono text-xs font-semibold shadow-[4px_4px_0_var(--color-charcoal)] ${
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
            aria-label="Tutup notifikasi"
            className="grid h-6 w-6 cursor-pointer place-items-center rounded-none border border-[var(--color-charcoal)] bg-[var(--color-paper)]"
          >
            <X size={12} />
          </button>
        </div>
      )}

      {isTechLead && createOpen && (
        <form
          onSubmit={handleCreateSubmit}
          className="rounded-none border-2 border-[var(--color-charcoal)] bg-[var(--color-white)] p-5 shadow-[6px_6px_0_var(--color-charcoal)]"
          noValidate
        >
          <div className="mb-4 flex items-center justify-between border-b border-[var(--color-charcoal)] pb-2.5">
            <span className="font-mono text-xs font-extrabold uppercase tracking-[0.12em]">
              Tambah Layanan Baru ke Service Impact Registry
            </span>
            <span className="font-mono text-[10px] font-bold uppercase text-[var(--color-muted-on-light)]">
              TECH_LEAD ONLY
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 lg:grid-cols-3">
            <div className="flex flex-col gap-1">
              <label
                htmlFor="svc-new-slug"
                className="font-mono text-[10px] font-bold uppercase tracking-[0.1em]"
              >
                Slug Unik
              </label>
              <input
                id="svc-new-slug"
                type="text"
                required
                value={newSlug}
                disabled={isCreating}
                onChange={(e) => setNewSlug(e.target.value)}
                placeholder="inventory-api"
                className="h-10 rounded-none border border-[var(--color-charcoal)] bg-[var(--color-paper)] px-3 font-mono text-xs outline-none focus:bg-[var(--color-white)]"
              />
            </div>

            <div className="flex flex-col gap-1">
              <label
                htmlFor="svc-new-name"
                className="font-mono text-[10px] font-bold uppercase tracking-[0.1em]"
              >
                Nama Layanan
              </label>
              <input
                id="svc-new-name"
                type="text"
                required
                value={newName}
                disabled={isCreating}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Inventory API"
                className="h-10 rounded-none border border-[var(--color-charcoal)] bg-[var(--color-paper)] px-3 text-xs font-medium outline-none focus:bg-[var(--color-white)]"
              />
            </div>

            <div className="flex flex-col gap-1">
              <label
                htmlFor="svc-new-endpoint"
                className="font-mono text-[10px] font-bold uppercase tracking-[0.1em]"
              >
                Endpoint Path
              </label>
              <input
                id="svc-new-endpoint"
                type="text"
                required
                value={newEndpointPath}
                disabled={isCreating}
                onChange={(e) => setNewEndpointPath(e.target.value)}
                placeholder="/api/inventory"
                className="h-10 rounded-none border border-[var(--color-charcoal)] bg-[var(--color-paper)] px-3 font-mono text-xs outline-none focus:bg-[var(--color-white)]"
              />
            </div>

            <div className="flex flex-col gap-1">
              <label
                htmlFor="svc-new-crit"
                className="font-mono text-[10px] font-bold uppercase tracking-[0.1em]"
              >
                Criticality
              </label>
              <select
                id="svc-new-crit"
                value={newCriticality}
                disabled={isCreating}
                onChange={(e) =>
                  setNewCriticality(e.target.value as IncidentSeverity)
                }
                className="h-10 rounded-none border border-[var(--color-charcoal)] bg-[var(--color-paper)] px-2.5 font-mono text-xs font-bold outline-none focus:bg-[var(--color-white)]"
              >
                {CRITICALITIES.map((crit) => (
                  <option key={crit} value={crit}>
                    {crit}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-1">
              <label
                htmlFor="svc-new-health"
                className="font-mono text-[10px] font-bold uppercase tracking-[0.1em]"
              >
                Health Status Awal
              </label>
              <select
                id="svc-new-health"
                value={newHealthStatus}
                disabled={isCreating}
                onChange={(e) =>
                  setNewHealthStatus(e.target.value as ServiceHealthStatus)
                }
                className="h-10 rounded-none border border-[var(--color-charcoal)] bg-[var(--color-paper)] px-2.5 font-mono text-xs font-bold outline-none focus:bg-[var(--color-white)]"
              >
                {HEALTH_STATUSES.map((hs) => (
                  <option key={hs} value={hs}>
                    {hs}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-1 md:col-span-2 lg:col-span-3">
              <label
                htmlFor="svc-new-desc"
                className="font-mono text-[10px] font-bold uppercase tracking-[0.1em]"
              >
                Deskripsi Dampak Bisnis & Tanggung Jawab
              </label>
              <textarea
                id="svc-new-desc"
                rows={2}
                required
                value={newDescription}
                disabled={isCreating}
                onChange={(e) => setNewDescription(e.target.value)}
                placeholder="Menangani reservasi stok barang sebelum order checkout dikonfirmasi."
                className="rounded-none border border-[var(--color-charcoal)] bg-[var(--color-paper)] p-3 text-xs leading-relaxed outline-none focus:bg-[var(--color-white)]"
              />
            </div>
          </div>

          <div className="mt-4 flex justify-end gap-2">
            <button
              type="button"
              disabled={isCreating}
              onClick={() => setCreateOpen(false)}
              className="min-h-9 cursor-pointer rounded-none border border-[var(--color-charcoal)] bg-[var(--color-paper)] px-4 font-mono text-[10px] font-bold uppercase"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isCreating}
              className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-none border border-[var(--color-charcoal)] bg-[var(--color-charcoal)] px-4 font-mono text-[10px] font-bold uppercase tracking-[0.1em] text-[var(--color-paper)] shadow-[2px_2px_0_var(--color-sage)] disabled:cursor-wait disabled:opacity-65"
            >
              {isCreating ? (
                <Loader2 size={13} className="animate-spin" aria-hidden="true" />
              ) : (
                <Plus size={13} aria-hidden="true" />
              )}
              <span>{isCreating ? "Menyimpan..." : "Simpan Layanan"}</span>
            </button>
          </div>
        </form>
      )}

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
        <div className="flex flex-col gap-3">
          {[1, 2, 3, 4, 5].map((idx) => (
            <div
              key={idx}
              className="h-24 animate-pulse rounded-none border border-[var(--color-charcoal)] bg-[var(--color-white)]"
            />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-none border-2 border-[var(--color-charcoal)] bg-[var(--color-white)] p-10 text-center font-mono text-xs font-bold uppercase">
          Belum ada layanan terdaftar di Service Impact Registry.
        </div>
      ) : (
        <div className="flex flex-col border-2 border-[var(--color-charcoal)] bg-[var(--color-white)] shadow-[6px_6px_0_var(--color-charcoal)]">
          {items.map((service, index) => {
            const isEditing = editingId === service.id;

            return (
              <div
                key={service.id}
                className={`p-4 sm:p-5 ${
                  index > 0 ? "border-t-2 border-[var(--color-charcoal)]" : ""
                }`}
              >
                {isEditing ? (
                  <form
                    onSubmit={(event) => handleEditSubmit(event, service.id)}
                    className="flex flex-col gap-3"
                    noValidate
                  >
                    <div className="flex items-center justify-between border-b border-[var(--color-soft-gray)] pb-2">
                      <span className="font-mono text-[11px] font-extrabold uppercase">
                        Edit Layanan // {service.slug}
                      </span>
                      <button
                        type="button"
                        disabled={isSavingEdit}
                        onClick={() => setEditingId(null)}
                        aria-label="Batal edit"
                        className="grid h-7 w-7 cursor-pointer place-items-center rounded-none border border-[var(--color-charcoal)] bg-[var(--color-paper)]"
                      >
                        <X size={13} />
                      </button>
                    </div>

                    <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-4">
                      <div className="flex flex-col gap-1">
                        <label
                          htmlFor={`edit-name-${service.id}`}
                          className="font-mono text-[9px] font-bold uppercase"
                        >
                          Nama Layanan
                        </label>
                        <input
                          id={`edit-name-${service.id}`}
                          type="text"
                          value={editName}
                          disabled={isSavingEdit}
                          onChange={(e) => setEditName(e.target.value)}
                          className="h-9 rounded-none border border-[var(--color-charcoal)] bg-[var(--color-paper)] px-2.5 text-xs font-medium outline-none focus:bg-[var(--color-white)]"
                        />
                      </div>

                      <div className="flex flex-col gap-1">
                        <label
                          htmlFor={`edit-endpoint-${service.id}`}
                          className="font-mono text-[9px] font-bold uppercase"
                        >
                          Endpoint Path
                        </label>
                        <input
                          id={`edit-endpoint-${service.id}`}
                          type="text"
                          value={editEndpointPath}
                          disabled={isSavingEdit}
                          onChange={(e) => setEditEndpointPath(e.target.value)}
                          className="h-9 rounded-none border border-[var(--color-charcoal)] bg-[var(--color-paper)] px-2.5 font-mono text-xs outline-none focus:bg-[var(--color-white)]"
                        />
                      </div>

                      <div className="flex flex-col gap-1">
                        <label
                          htmlFor={`edit-crit-${service.id}`}
                          className="font-mono text-[9px] font-bold uppercase"
                        >
                          Criticality
                        </label>
                        <select
                          id={`edit-crit-${service.id}`}
                          value={editCriticality}
                          disabled={isSavingEdit}
                          onChange={(e) =>
                            setEditCriticality(e.target.value as IncidentSeverity)
                          }
                          className="h-9 rounded-none border border-[var(--color-charcoal)] bg-[var(--color-paper)] px-2.5 font-mono text-xs font-bold outline-none focus:bg-[var(--color-white)]"
                        >
                          {CRITICALITIES.map((crit) => (
                            <option key={crit} value={crit}>
                              {crit}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="flex flex-col gap-1">
                        <label
                          htmlFor={`edit-health-${service.id}`}
                          className="font-mono text-[9px] font-bold uppercase"
                        >
                          Health Status
                        </label>
                        <select
                          id={`edit-health-${service.id}`}
                          value={editHealthStatus}
                          disabled={isSavingEdit}
                          onChange={(e) =>
                            setEditHealthStatus(
                              e.target.value as ServiceHealthStatus,
                            )
                          }
                          className="h-9 rounded-none border border-[var(--color-charcoal)] bg-[var(--color-paper)] px-2.5 font-mono text-xs font-bold outline-none focus:bg-[var(--color-white)]"
                        >
                          {HEALTH_STATUSES.map((hs) => (
                            <option key={hs} value={hs}>
                              {hs}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="flex flex-col gap-1 md:col-span-2 lg:col-span-4">
                        <label
                          htmlFor={`edit-desc-${service.id}`}
                          className="font-mono text-[9px] font-bold uppercase"
                        >
                          Deskripsi
                        </label>
                        <textarea
                          id={`edit-desc-${service.id}`}
                          rows={2}
                          value={editDescription}
                          disabled={isSavingEdit}
                          onChange={(e) => setEditDescription(e.target.value)}
                          className="rounded-none border border-[var(--color-charcoal)] bg-[var(--color-paper)] p-2.5 text-xs outline-none focus:bg-[var(--color-white)]"
                        />
                      </div>
                    </div>

                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        disabled={isSavingEdit}
                        onClick={() => setEditingId(null)}
                        className="min-h-8 cursor-pointer rounded-none border border-[var(--color-charcoal)] bg-[var(--color-paper)] px-3 font-mono text-[10px] font-bold uppercase"
                      >
                        Batal
                      </button>
                      <button
                        type="submit"
                        disabled={isSavingEdit}
                        className="inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-none border border-[var(--color-charcoal)] bg-[var(--color-sage)] px-3.5 font-mono text-[10px] font-extrabold uppercase shadow-[2px_2px_0_var(--color-charcoal)] disabled:cursor-wait disabled:opacity-65"
                      >
                        {isSavingEdit ? (
                          <Loader2 size={12} className="animate-spin" aria-hidden="true" />
                        ) : (
                          <Save size={12} aria-hidden="true" />
                        )}
                        <span>{isSavingEdit ? "Menyimpan..." : "Simpan Perubahan"}</span>
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_auto] lg:items-center">
                    <div className="min-w-0">
                      <div className="mb-1.5 flex flex-wrap items-center gap-2">
                        <span
                          className={`rounded-none border border-[var(--color-charcoal)] px-2 py-0.5 font-mono text-[10px] font-extrabold uppercase ${SEVERITY_BADGE_CLASS[service.criticality]}`}
                        >
                          {service.criticality}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 rounded-none border border-[var(--color-charcoal)] px-2 py-0.5 font-mono text-[10px] font-bold uppercase ${HEALTH_BADGE_CLASS[service.healthStatus]}`}
                        >
                          {service.healthStatus === "OPERATIONAL" ? (
                            <CheckCircle2 size={11} aria-hidden="true" />
                          ) : (
                            <AlertTriangle size={11} aria-hidden="true" />
                          )}
                          <span>{service.healthStatus}</span>
                        </span>
                        <code className="border border-[var(--color-charcoal)] bg-[var(--color-paper)] px-2 py-0.5 font-mono text-[10px] font-bold">
                          {service.slug}
                        </code>
                        <code className="bg-[var(--color-soft-gray)] px-2 py-0.5 font-mono text-[10px] font-semibold">
                          {service.endpointPath}
                        </code>
                      </div>

                      <div className="flex items-center gap-2">
                        <Server size={14} strokeWidth={2} aria-hidden="true" />
                        <h2 className="m-0 font-sans text-base font-extrabold">
                          {service.name}
                        </h2>
                      </div>

                      <p className="mt-1 mb-0 max-w-3xl text-xs leading-relaxed text-[var(--color-muted-on-light)]">
                        {service.description}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 lg:flex-col lg:items-end">
                      <span className="inline-flex items-center gap-1 font-mono text-[10px] font-semibold text-[var(--color-muted-on-light)]">
                        <Clock size={11} aria-hidden="true" />
                        <span>Diperbarui {formatTimestamp(service.updatedAt)}</span>
                      </span>

                      {isTechLead && (
                        <button
                          type="button"
                          onClick={() => startEditing(service)}
                          className="inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-none border border-[var(--color-charcoal)] bg-[var(--color-paper)] px-3 font-mono text-[10px] font-bold uppercase tracking-[0.08em] shadow-[2px_2px_0_var(--color-charcoal)] hover:bg-[var(--color-powder-blue)]"
                        >
                          <Pencil size={11} aria-hidden="true" />
                          <span>Edit</span>
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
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
