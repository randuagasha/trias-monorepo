"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  Loader2,
  MessageSquareWarning,
  RefreshCw,
  Send,
  Server,
} from "lucide-react";
import { api } from "@/lib/api-client";
import { extractApiError } from "@/lib/auth";
import { formatTimestamp } from "@/lib/incident-ui";

type HealthStatus = "OPERATIONAL" | "DEGRADED" | "OUTAGE";
type UpdateState = "INVESTIGATING" | "IDENTIFIED" | "MONITORING" | "RESOLVED";

interface PublicService {
  id: string;
  slug: string;
  name: string;
  endpointPath: string;
  criticality: "P0" | "P1" | "P2" | "P3";
  healthStatus: HealthStatus;
  description: string;
  updatedAt: string | Date;
}

interface PublicStatusUpdate {
  id: string;
  incidentId: string | null;
  serviceId: string | null;
  serviceSlug: string | null;
  serviceName: string | null;
  title: string;
  message: string;
  state: UpdateState;
  publishedAt: string | Date;
}

interface PublicStatusData {
  overallStatus: HealthStatus;
  updatedAt: string;
  services: PublicService[];
  updates: PublicStatusUpdate[];
}

const HEALTH_STYLE: Record<
  HealthStatus,
  { bg: string; label: string; headline: string; subtext: string }
> = {
  OPERATIONAL: {
    bg: "bg-[var(--color-sage)]",
    label: "OPERATIONAL",
    headline: "Seluruh Sistem Beroperasi Normal",
    subtext: "Seluruh layanan inti TRIASE merespons normal tanpa gangguan aktif.",
  },
  DEGRADED: {
    bg: "bg-[var(--color-powder-blue)]",
    label: "DEGRADED",
    headline: "Sebagian Layanan Mengalami Penurunan Performa",
    subtext: "Tim engineering sedang memantau dan melakukan mitigasi pada layanan terdampak.",
  },
  OUTAGE: {
    bg: "bg-[var(--color-dusty-rose)]",
    label: "OUTAGE",
    headline: "Gangguan Layanan Kritis Sedang Ditangani",
    subtext: "Insiden aktif telah teridentifikasi dan sedang dalam proses penanganan prioritas.",
  },
};

const UPDATE_STATE_STYLE: Record<UpdateState, string> = {
  INVESTIGATING: "bg-[var(--color-dusty-rose)]",
  IDENTIFIED: "bg-[var(--color-powder-blue)]",
  MONITORING: "bg-[var(--color-powder-blue)]",
  RESOLVED: "bg-[var(--color-sage)]",
};

export default function PublicStatusPage() {
  const [data, setData] = useState<PublicStatusData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [reporterName, setReporterName] = useState("");
  const [serviceSlug, setServiceSlug] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [reportError, setReportError] = useState<string | null>(null);
  const [submittedCode, setSubmittedCode] = useState<string | null>(null);

  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    let active = true;

    async function fetchStatus() {
      try {
        const response = await api.api.status.get();
        if (!active) return;
        if (response.error || !response.data) {
          setLoadError(
            extractApiError(response.error, "Gagal memuat status layanan publik."),
          );
          return;
        }
        setLoadError(null);
        setData(response.data as PublicStatusData);
      } catch {
        if (active) {
          setLoadError("Tidak dapat terhubung ke server status TRIASE.");
        }
      } finally {
        if (active) {
          setIsLoading(false);
        }
      }
    }

    void fetchStatus();
    return () => {
      active = false;
    };
  }, [reloadTick]);

  const handleRefresh = () => {
    setIsLoading(true);
    setLoadError(null);
    setReloadTick((prev) => prev + 1);
  };

  const handleReportSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSubmitting) return;

    const trimmedName = reporterName.trim();
    const trimmedTitle = title.trim();
    const trimmedDesc = description.trim();

    if (trimmedName.length < 2) {
      setReportError("Nama pelapor minimal 2 karakter.");
      return;
    }
    if (trimmedTitle.length < 3) {
      setReportError("Ringkasan gangguan minimal 3 karakter.");
      return;
    }
    if (trimmedDesc.length < 5) {
      setReportError("Detail kendala minimal 5 karakter.");
      return;
    }

    setIsSubmitting(true);
    setReportError(null);
    setSubmittedCode(null);

    try {
      const response = await api.api.status.report.post({
        reporterName: trimmedName,
        ...(serviceSlug ? { serviceSlug } : {}),
        title: trimmedTitle,
        description: trimmedDesc,
      });

      if (response.status === 429) {
        const retryAfter = response.headers
          ? new Headers(response.headers).get("Retry-After")
          : null;
        const fallback = retryAfter
          ? `Terlalu banyak laporan (429). Coba lagi dalam ${retryAfter} detik.`
          : "Batas pengiriman laporan tercapai (429). Mohon tunggu sebentar.";
        setReportError(extractApiError(response.error, fallback));
        return;
      }

      if (response.error || !response.data?.incidentCode) {
        setReportError(
          extractApiError(response.error, "Gagal mengirim laporan gangguan."),
        );
        return;
      }

      setSubmittedCode(response.data.incidentCode);
      setReporterName("");
      setServiceSlug("");
      setTitle("");
      setDescription("");
    } catch {
      setReportError("Gagal menghubungi server saat mengirim laporan.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const overallMeta = data ? HEALTH_STYLE[data.overallStatus] : null;

  return (
    <div className="flex min-h-svh flex-col bg-[var(--color-paper)] bg-[linear-gradient(rgba(52,58,54,0.04)_1px,transparent_1px),linear-gradient(90deg,rgba(52,58,54,0.04)_1px,transparent_1px)] bg-[size:48px_48px] text-[var(--color-charcoal)]">
      <header className="border-b-2 border-[var(--color-charcoal)] bg-[var(--color-paper)]">
        <div className="mx-auto flex min-h-[72px] max-w-[1280px] flex-wrap items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <Link
            href="/"
            className="inline-flex items-center gap-2.5 text-[var(--color-charcoal)] no-underline"
          >
            <span
              className="grid h-7 w-7 place-items-center rounded-none border border-[var(--color-charcoal)] bg-[var(--color-sage)] font-mono text-sm font-extrabold shadow-[2px_2px_0_var(--color-charcoal)]"
              aria-hidden="true"
            >
              T
            </span>
            <span className="font-sans text-sm font-extrabold uppercase tracking-[0.14em]">
              TRIASE
              <span className="ml-1 font-mono text-[10px] font-semibold text-[var(--color-muted-on-light)]">
                {"// STATUS PUBLIK"}
              </span>
            </span>
          </Link>

          <div className="flex items-center gap-2">
            <Link
              href="/"
              className="inline-flex min-h-9 items-center rounded-none border border-[var(--color-charcoal)] bg-[var(--color-white)] px-3 font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[var(--color-charcoal)] no-underline shadow-[2px_2px_0_var(--color-charcoal)] hover:bg-[var(--color-sage)]"
            >
              Beranda
            </Link>
            <Link
              href="/login"
              className="inline-flex min-h-9 items-center gap-1.5 rounded-none border border-[var(--color-charcoal)] bg-[var(--color-charcoal)] px-3 font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[var(--color-paper)] no-underline shadow-[2px_2px_0_var(--color-powder-blue)] hover:bg-[var(--color-powder-blue)] hover:text-[var(--color-charcoal)]"
            >
              <span>Portal Operator</span>
              <ArrowRight size={12} aria-hidden="true" />
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-[1280px] flex-1 flex-col gap-8 px-4 py-8 sm:px-6 lg:px-8">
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
              className="min-h-8 cursor-pointer rounded-none border border-[var(--color-charcoal)] bg-[var(--color-paper)] px-3 font-mono text-[10px] font-bold uppercase tracking-[0.08em]"
            >
              Coba Lagi
            </button>
          </div>
        )}

        <section
          className={`rounded-none border-2 border-[var(--color-charcoal)] p-6 shadow-[6px_6px_0_var(--color-charcoal)] ${
            overallMeta ? overallMeta.bg : "bg-[var(--color-white)]"
          }`}
        >
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="mb-2 inline-flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-[0.14em]">
                <Activity size={13} strokeWidth={2.2} aria-hidden="true" />
                <span>
                  STATUS KESELURUHAN // {overallMeta ? overallMeta.label : "MEMUAT"}
                </span>
              </p>
              <h1 className="m-0 font-sans text-[clamp(28px,3.6vw,44px)] font-[850] uppercase leading-[1.02] tracking-[-0.04em]">
                {overallMeta ? overallMeta.headline : "Memuat Status Layanan..."}
              </h1>
              <p className="mt-2 max-w-2xl text-sm font-medium leading-relaxed">
                {overallMeta
                  ? overallMeta.subtext
                  : "Mengambil pembaruan terbaru dari registri layanan produksi."}
              </p>
            </div>

            <div className="flex flex-col items-end gap-2">
              <button
                type="button"
                onClick={handleRefresh}
                disabled={isLoading}
                className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-none border border-[var(--color-charcoal)] bg-[var(--color-paper)] px-3 font-mono text-[10px] font-bold uppercase tracking-[0.08em] shadow-[2px_2px_0_var(--color-charcoal)] hover:bg-[var(--color-white)] disabled:cursor-wait disabled:opacity-65"
              >
                <RefreshCw
                  size={12}
                  className={isLoading ? "animate-spin" : ""}
                  aria-hidden="true"
                />
                <span>Perbarui</span>
              </button>
              {data?.updatedAt && (
                <span className="font-mono text-[10px] font-semibold">
                  Diperbarui: {formatTimestamp(data.updatedAt)}
                </span>
              )}
            </div>
          </div>
        </section>

        <div className="grid grid-cols-1 gap-8 lg:grid-cols-[1.25fr_0.75fr] lg:items-start">
          <div className="flex flex-col gap-8">
            <section>
              <div className="mb-3 flex items-center justify-between gap-2">
                <h2 className="m-0 font-mono text-xs font-extrabold uppercase tracking-[0.14em]">
                  01 // Kesehatan Layanan Inti ({data?.services.length ?? 0})
                </h2>
                <span className="font-mono text-[10px] font-semibold uppercase text-[var(--color-muted-on-light)]">
                  REAL-TIME REGISTRY
                </span>
              </div>

              {isLoading && !data ? (
                <div className="flex flex-col gap-2.5">
                  {[1, 2, 3, 4, 5].map((idx) => (
                    <div
                      key={idx}
                      className="h-20 animate-pulse rounded-none border border-[var(--color-charcoal)] bg-[var(--color-white)]"
                    />
                  ))}
                </div>
              ) : (
                <div className="flex flex-col border-2 border-[var(--color-charcoal)] bg-[var(--color-white)] shadow-[5px_5px_0_var(--color-charcoal)]">
                  {(data?.services ?? []).map((service, index) => {
                    const meta = HEALTH_STYLE[service.healthStatus];
                    return (
                      <div
                        key={service.id}
                        className={`flex flex-wrap items-center justify-between gap-4 p-4 ${
                          index > 0 ? "border-t border-[var(--color-charcoal)]" : ""
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <Server size={14} strokeWidth={2} aria-hidden="true" />
                            <strong className="font-sans text-sm font-bold">
                              {service.name}
                            </strong>
                            <code className="bg-[var(--color-paper)] px-1.5 py-0.5 font-mono text-[10px] font-semibold">
                              {service.endpointPath}
                            </code>
                            <span className="border border-[var(--color-charcoal)] bg-[var(--color-soft-gray)] px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase">
                              {service.criticality}
                            </span>
                          </div>
                          <p className="mt-1 mb-0 text-xs leading-relaxed text-[var(--color-muted-on-light)]">
                            {service.description}
                          </p>
                        </div>

                        <span
                          className={`inline-flex shrink-0 items-center gap-1.5 rounded-none border border-[var(--color-charcoal)] px-2.5 py-1 font-mono text-[10px] font-bold uppercase tracking-[0.08em] ${meta.bg}`}
                        >
                          {service.healthStatus === "OPERATIONAL" ? (
                            <CheckCircle2 size={12} aria-hidden="true" />
                          ) : (
                            <AlertTriangle size={12} aria-hidden="true" />
                          )}
                          <span>{meta.label}</span>
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            <section>
              <div className="mb-3 flex items-center justify-between gap-2">
                <h2 className="m-0 font-mono text-xs font-extrabold uppercase tracking-[0.14em]">
                  02 // Linimasa Pembaruan Insiden
                </h2>
                <span className="font-mono text-[10px] font-semibold uppercase text-[var(--color-muted-on-light)]">
                  PUBLIK TERVERIFIKASI
                </span>
              </div>

              {!data || data.updates.length === 0 ? (
                <div className="rounded-none border border-[var(--color-charcoal)] bg-[var(--color-white)] p-6 font-mono text-xs text-[var(--color-muted-on-light)]">
                  Belum ada catatan pembaruan status publik.
                </div>
              ) : (
                <ol className="m-0 flex list-none flex-col gap-3 p-0">
                  {data.updates.map((update) => (
                    <li
                      key={update.id}
                      className="rounded-none border border-[var(--color-charcoal)] bg-[var(--color-white)] p-4 shadow-[3px_3px_0_var(--color-charcoal)]"
                    >
                      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`rounded-none border border-[var(--color-charcoal)] px-2 py-0.5 font-mono text-[10px] font-bold uppercase ${UPDATE_STATE_STYLE[update.state]}`}
                          >
                            {update.state}
                          </span>
                          {update.serviceName && (
                            <span className="font-mono text-[10px] font-bold uppercase text-[var(--color-muted-on-light)]">
                              {update.serviceName}
                            </span>
                          )}
                        </div>
                        <span className="inline-flex items-center gap-1 font-mono text-[10px] font-semibold text-[var(--color-muted-on-light)]">
                          <Clock size={11} aria-hidden="true" />
                          <span>{formatTimestamp(update.publishedAt)}</span>
                        </span>
                      </div>
                      <h3 className="m-0 text-sm font-bold">{update.title}</h3>
                      <p className="mt-1.5 mb-0 text-xs leading-relaxed text-[var(--color-muted-on-light)]">
                        {update.message}
                      </p>
                    </li>
                  ))}
                </ol>
              )}
            </section>
          </div>

          <aside className="rounded-none border-2 border-[var(--color-charcoal)] bg-[var(--color-white)] p-5 shadow-[6px_6px_0_var(--color-charcoal)]">
            <div className="mb-4 border-b border-[var(--color-charcoal)] pb-3">
              <p className="mb-1 inline-flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--color-muted-on-light)]">
                <MessageSquareWarning size={13} aria-hidden="true" />
                <span>LAPORAN GANGGUAN PELANGGAN</span>
              </p>
              <h2 className="m-0 font-sans text-xl font-extrabold uppercase tracking-[-0.03em]">
                Alami Kendala?
              </h2>
              <p className="mt-1 mb-0 text-xs leading-relaxed text-[var(--color-muted-on-light)]">
                Laporkan gangguan tanpa perlu login. Tiket Anda akan langsung masuk ke antrean triase tim engineering.
              </p>
            </div>

            {submittedCode && (
              <div
                role="status"
                className="mb-4 flex items-start gap-2.5 rounded-none border border-[var(--color-charcoal)] bg-[var(--color-sage)] p-3 shadow-[3px_3px_0_var(--color-charcoal)]"
              >
                <Check size={15} strokeWidth={2.5} className="mt-0.5 shrink-0" aria-hidden="true" />
                <div className="font-mono text-[11px] leading-relaxed">
                  <strong className="block uppercase">Laporan Diterima</strong>
                  <span>
                    Nomor tiket insiden Anda:{" "}
                    <code className="border border-[var(--color-charcoal)] bg-[var(--color-white)] px-1.5 py-0.5 font-bold">
                      {submittedCode}
                    </code>
                  </span>
                </div>
              </div>
            )}

            {reportError && (
              <div
                role="alert"
                className="mb-4 flex items-start gap-2 rounded-none border border-[var(--color-charcoal)] bg-[var(--color-dusty-rose)] p-3 font-mono text-[11px] font-semibold"
              >
                <AlertCircle size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
                <span>{reportError}</span>
              </div>
            )}

            <form onSubmit={handleReportSubmit} className="flex flex-col gap-3.5" noValidate>
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="status-reporter-name"
                  className="font-mono text-[10px] font-bold uppercase tracking-[0.1em]"
                >
                  Nama Pelapor
                </label>
                <input
                  id="status-reporter-name"
                  type="text"
                  required
                  value={reporterName}
                  onChange={(e) => {
                    setReporterName(e.target.value);
                    if (reportError) setReportError(null);
                  }}
                  placeholder="Contoh: Budi Santoso"
                  disabled={isSubmitting}
                  className="h-10 rounded-none border border-[var(--color-charcoal)] bg-[var(--color-paper)] px-3 text-xs font-medium outline-none focus:bg-[var(--color-white)] focus:shadow-[3px_3px_0_var(--color-charcoal)]"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="status-service-slug"
                  className="font-mono text-[10px] font-bold uppercase tracking-[0.1em]"
                >
                  Layanan Terdampak (Opsional)
                </label>
                <select
                  id="status-service-slug"
                  value={serviceSlug}
                  onChange={(e) => setServiceSlug(e.target.value)}
                  disabled={isSubmitting}
                  className="h-10 rounded-none border border-[var(--color-charcoal)] bg-[var(--color-paper)] px-2.5 font-mono text-[11px] font-semibold outline-none focus:bg-[var(--color-white)]"
                >
                  <option value="">Tidak yakin / Layanan umum</option>
                  {(data?.services ?? []).map((svc) => (
                    <option key={svc.slug} value={svc.slug}>
                      {svc.name} ({svc.slug})
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="status-report-title"
                  className="font-mono text-[10px] font-bold uppercase tracking-[0.1em]"
                >
                  Ringkasan Gangguan
                </label>
                <input
                  id="status-report-title"
                  type="text"
                  required
                  value={title}
                  onChange={(e) => {
                    setTitle(e.target.value);
                    if (reportError) setReportError(null);
                  }}
                  placeholder="Contoh: Gagal menyelesaikan checkout"
                  disabled={isSubmitting}
                  className="h-10 rounded-none border border-[var(--color-charcoal)] bg-[var(--color-paper)] px-3 text-xs font-medium outline-none focus:bg-[var(--color-white)] focus:shadow-[3px_3px_0_var(--color-charcoal)]"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="status-report-desc"
                  className="font-mono text-[10px] font-bold uppercase tracking-[0.1em]"
                >
                  Detail Kendala
                </label>
                <textarea
                  id="status-report-desc"
                  rows={4}
                  required
                  value={description}
                  onChange={(e) => {
                    setDescription(e.target.value);
                    if (reportError) setReportError(null);
                  }}
                  placeholder="Jelaskan halaman yang diakses, pesan error yang muncul, dan waktu kejadian..."
                  disabled={isSubmitting}
                  className="rounded-none border border-[var(--color-charcoal)] bg-[var(--color-paper)] p-3 text-xs font-medium leading-relaxed outline-none focus:bg-[var(--color-white)] focus:shadow-[3px_3px_0_var(--color-charcoal)]"
                />
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="mt-1 inline-flex min-h-11 w-full cursor-pointer items-center justify-between rounded-none border border-[var(--color-charcoal)] bg-[var(--color-sage)] px-4 font-mono text-[11px] font-bold uppercase tracking-[0.12em] shadow-[4px_4px_0_var(--color-charcoal)] transition-[transform,box-shadow,background-color] duration-120 ease-out hover:-translate-x-px hover:-translate-y-px hover:bg-[var(--color-powder-blue)] hover:shadow-[5px_5px_0_var(--color-charcoal)] disabled:cursor-wait disabled:opacity-65 motion-reduce:transition-none"
              >
                <span>{isSubmitting ? "Mengirim Laporan..." : "Kirim Laporan Gangguan"}</span>
                {isSubmitting ? (
                  <Loader2 size={14} className="animate-spin" aria-hidden="true" />
                ) : (
                  <Send size={14} aria-hidden="true" />
                )}
              </button>
            </form>
          </aside>
        </div>
      </main>

      <footer className="border-t border-[rgba(52,58,54,0.2)] bg-[var(--color-paper)]">
        <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-2 px-4 py-3 font-mono text-[9px] font-semibold uppercase tracking-[0.12em] text-[var(--color-muted-on-light)] sm:px-6 lg:px-8">
          <span>TRIASE // PUBLIC STATUS CONSOLE</span>
          <span>TRANSPARENSI OPERASIONAL REAL-TIME</span>
        </div>
      </footer>
    </div>
  );
}
