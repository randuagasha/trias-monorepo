import { AlertTriangle, CheckCircle2, Clock, Pencil, Server } from "lucide-react";
import { SEVERITY_BADGE_CLASS, formatTimestamp } from "@/lib/incident-ui";
import type { ServiceHealthStatus,ServiceItem } from "./types";

const HEALTH_BADGE_CLASS: Record<ServiceHealthStatus, string> = {
  OPERATIONAL: "bg-[var(--color-sage)] text-[var(--color-charcoal)]",
  DEGRADED: "bg-[var(--color-powder-blue)] text-[var(--color-charcoal)]",
  OUTAGE: "bg-[var(--color-dusty-rose)] text-[var(--color-charcoal)]",
};

export function ServiceRow({ service, isTechLead, onEdit }: {
  service: ServiceItem;
  isTechLead: boolean;
  onEdit: () => void;
}) {
  return (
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
          <code className="max-w-full wrap-anywhere border border-[var(--color-charcoal)] bg-[var(--color-paper)] px-2 py-0.5 font-mono text-[10px] font-bold">
            {service.slug}
          </code>
          <code className="max-w-full wrap-anywhere bg-[var(--color-soft-gray)] px-2 py-0.5 font-mono text-[10px] font-semibold">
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
          <span>Updated {formatTimestamp(service.updatedAt)}</span>
        </span>

        {isTechLead && (
          <button
            type="button"
            onClick={onEdit}
            className="inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-none border border-[var(--color-charcoal)] bg-[var(--color-paper)] px-3 font-mono text-[10px] font-bold uppercase tracking-[0.08em] hover:bg-[var(--color-powder-blue)]"
          >
            <Pencil size={11} aria-hidden="true" />
            <span>Edit</span>
          </button>
        )}
      </div>
    </div>
  );
}
