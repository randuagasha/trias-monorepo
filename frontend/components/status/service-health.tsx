import { EmptyState } from "@/components/ui/empty-state";
import { LoadingSkeleton } from "@/components/ui/loading-skeleton";
import { AlertTriangle, CheckCircle2, Server } from "lucide-react";
import type { PublicStatusData } from "./types";
import { HEALTH_STYLE } from "./health-style";

export function ServiceHealth({
  data,
  isLoading,
}: {
  data: PublicStatusData | null;
  isLoading: boolean;
}) {
  return (
    <section>
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 data-scroll-reveal="rise" className="m-0 font-sans text-xl font-bold tracking-tight">
          Status layanan ({data?.services.length ?? 0})
        </h2>
      </div>

      {isLoading && !data ? (
        <LoadingSkeleton label="Memuat status layanan" />
      ) : !data?.services.length ? (
        <EmptyState title="Status layanan belum tersedia" />
      ) : (
        <div data-scroll-stagger className="flex flex-col border border-[var(--color-charcoal)] bg-[var(--color-white)]">
          {(data?.services ?? []).map((service, index) => {
            const meta = HEALTH_STYLE[service.healthStatus];
            return (
              <div
                key={service.id}
                data-scroll-reveal="rise"
                className={`flex flex-col items-start gap-3 p-4 sm:flex-row sm:items-center sm:justify-between ${
                  index > 0 ? "border-t border-[var(--color-charcoal)]" : ""
                }`}
              >
                <div className="min-w-0 max-w-full sm:flex-1">
                  <div className="flex min-w-0 flex-wrap items-center gap-2">
                    <Server size={14} strokeWidth={2} aria-hidden="true" />
                    <strong className="font-sans text-base font-bold wrap-anywhere">{service.name}</strong>
                    <code className="max-w-full wrap-anywhere bg-[var(--color-paper)] px-1.5 py-0.5 font-mono text-[13px] font-semibold">
                      {service.endpointPath}
                    </code>
                    <span className="border border-[var(--color-charcoal)] bg-[var(--color-soft-gray)] px-1.5 py-0.5 text-sm font-semibold wrap-anywhere">
                      {service.criticality}
                    </span>
                  </div>
                  <p className="mt-1 mb-0 text-[15px] leading-relaxed wrap-anywhere text-[var(--color-muted-on-light)]">
                    {service.description}
                  </p>
                </div>

                <span
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-none border border-[var(--color-charcoal)] px-2.5 py-1 text-sm font-semibold ${meta.bg}`}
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
  );
}
