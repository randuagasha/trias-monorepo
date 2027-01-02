"use client";

import { ScrollRevealMain } from "@/components/ui/scroll-reveal-main";
import { AlertBanner } from "@/components/ui/alert-banner";
import { IncidentReportForm } from "@/components/status/incident-report-form";
import { ServiceHealth } from "@/components/status/service-health";
import { StatusTimeline } from "@/components/status/status-timeline";
import { HEALTH_STYLE } from "@/components/status/health-style";
import type { PublicStatusData } from "@/components/status/types";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Activity, ArrowRight, RefreshCw } from "lucide-react";
import { api } from "@/lib/api-client";
import { extractApiError, verifyStoredSession } from "@/lib/auth";
import { formatTimestamp } from "@/lib/incident-ui";

export default function PublicStatusPage() {
  const [hasSession, setHasSession] = useState(false);

  useEffect(() => {
    let active = true;
    void verifyStoredSession().then((user) => {
      if (active) setHasSession(Boolean(user));
    });
    return () => {
      active = false;
    };
  }, []);

  const [data, setData] = useState<PublicStatusData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    let active = true;

    async function fetchStatus() {
      try {
        const response = await api.api.status.get({
          query: { projectId: new URLSearchParams(window.location.search).get("projectId") ?? undefined },
        });
        if (!active) return;
        if (response.error || !response.data) {
          setLoadError(
            extractApiError(response.error, "Status layanan gagal dimuat."),
          );
          return;
        }
        setLoadError(null);
        setData(response.data as PublicStatusData);
      } catch {
        if (active) {
          setLoadError("Server status TRIASE tidak dapat dihubungi.");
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

  useEffect(() => {
    if (!data || !window.location.hash) return;
    const id = window.location.hash.slice(1);
    if (data.updates.some((update) => update.id === id)) {
      document.getElementById(id)?.scrollIntoView({ block: "center" });
    }
  }, [data]);

  const handleRefresh = () => {
    setIsLoading(true);
    setLoadError(null);
    setReloadTick((prev) => prev + 1);
  };

  const overallMeta = data?.services.length === 0
    ? { bg: "bg-[var(--color-white)]", label: "Belum ada data", headline: "Belum ada layanan", subtext: "Tim belum menambahkan layanan aktif." }
    : data ? HEALTH_STYLE[data.overallStatus] : null;

  return (
    <div
      className={
        "public-status flex min-h-svh flex-col bg-[var(--color-paper)] text-[var(--color-charcoal)]"
      }
    >
      <header className="border-b border-[var(--color-charcoal)] bg-[var(--color-paper)]">
        <div className="mx-auto flex min-h-[72px] max-w-[1280px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
          <Link
            href="/"
            className="inline-flex items-center gap-2.5 text-[var(--color-charcoal)] no-underline"
          >
            <span
              className="grid h-7 w-7 place-items-center rounded-none border border-[var(--color-charcoal)] bg-[var(--color-sage)] font-mono text-sm font-extrabold"
              aria-hidden="true"
            >
              T
            </span>
            <span className="font-sans text-sm font-extrabold uppercase tracking-[0.14em]">
              TRIASE
              <span className="ml-1 font-mono text-[13px] font-semibold text-[var(--color-muted-on-light)]">
                {"// STATUS PUBLIK"}
              </span>
            </span>
          </Link>

          <div className="flex items-center gap-2">
            <Link
              href="/"
              className={
                "inline-flex min-h-11 items-center rounded-none border " +
                "border-[var(--color-charcoal)] bg-[var(--color-white)] px-3 font-mono " +
                "text-sm font-semibold " +
                "text-[var(--color-charcoal)] no-underline hover:bg-[var(--color-sage)]"
              }
            >
              Beranda
            </Link>
            <Link
              href={hasSession ? "/incidents" : "/login"}
              className={
                "inline-flex min-h-11 items-center gap-1.5 rounded-none border " +
                "border-[var(--color-charcoal)] bg-[var(--color-charcoal)] px-3 " +
                "text-sm font-semibold " +
                "text-[var(--color-paper)] no-underline " +
                "hover:bg-[var(--color-powder-blue)] hover:text-[var(--color-charcoal)]"
              }
            >
              <span>{hasSession ? "Buka ruang kerja" : "Masuk"}</span>
              <ArrowRight size={12} aria-hidden="true" />
            </Link>
          </div>
        </div>
      </header>

      <ScrollRevealMain className="mx-auto flex w-full max-w-[1280px] flex-1 flex-col gap-8 px-4 py-8 sm:px-6 lg:px-8">
        {loadError && (
          <AlertBanner
            action={
              <button
                type="button"
                onClick={handleRefresh}
                className={
                  "min-h-11 cursor-pointer rounded-none border " +
                  "border-[var(--color-charcoal)] bg-[var(--color-paper)] px-3 font-mono " +
                  "text-sm font-semibold"
                }
              >
                Coba lagi
              </button>
            }
          >
            {loadError}
          </AlertBanner>
        )}

        <section
          className={`rounded-none border border-[var(--color-charcoal)] p-6 ${
            overallMeta ? overallMeta.bg : "bg-[var(--color-white)]"
          }`}
        >
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="mb-2 inline-flex items-center gap-2 text-sm font-semibold">
                <Activity size={13} strokeWidth={2.2} aria-hidden="true" />
                <span className="wrap-anywhere">{data?.projectName} · STATUS LAYANAN · {overallMeta ? overallMeta.label : "MEMUAT"}</span>
              </p>
              <h1 className="m-0 font-sans text-2xl sm:text-3xl font-[850] uppercase leading-[1.02] tracking-[-0.04em]">
                {overallMeta ? overallMeta.headline : "Memuat status layanan…"}
              </h1>
              <p className="mt-2 max-w-2xl text-base font-medium leading-relaxed">
                {overallMeta ? overallMeta.subtext : "Mengambil informasi terbaru."}
              </p>
            </div>

            <div className="flex flex-col items-start gap-2 sm:items-end">
              <button
                type="button"
                onClick={handleRefresh}
                disabled={isLoading}
                className={
                  "inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-none " +
                  "border border-[var(--color-charcoal)] bg-[var(--color-paper)] px-3 " +
                  "text-sm font-semibold " +
                  "hover:bg-[var(--color-white)] disabled:cursor-wait disabled:opacity-65"
                }
              >
                <RefreshCw
                  size={12}
                  className={isLoading ? "motion-safe:animate-spin" : ""}
                  aria-hidden="true"
                />
                <span>Muat ulang</span>
              </button>
              {data?.updatedAt && (
                <span className="font-mono text-[13px] font-semibold">
                  Data dimuat {formatTimestamp(data.updatedAt)}
                </span>
              )}
            </div>
          </div>
        </section>

        <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,0.75fr)] lg:items-start">
          <div className="flex min-w-0 flex-col gap-8">
            <ServiceHealth data={data} isLoading={isLoading} />

            <StatusTimeline data={data} isLoading={isLoading} />
          </div>

          {data && <IncidentReportForm services={data.services} />}
        </div>
      </ScrollRevealMain>

      <footer className="border-t border-[rgba(52,58,54,0.2)] bg-[var(--color-paper)]">
        <div
          className={
            "mx-auto flex max-w-[1280px] flex-wrap items-center justify-between " +
            "gap-2 px-4 py-3 font-mono text-[13px] font-semibold " +
            "tracking-[0.12em] text-[var(--color-muted-on-light)] sm:px-6 lg:px-8"
          }
        >
          <span>TRIASE // STATUS PUBLIK</span>
          <span>STATUS LAYANAN TERKINI</span>
        </div>
      </footer>
    </div>
  );
}
