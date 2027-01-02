import { ArrowUpRight } from "lucide-react";
import { formatTimestamp } from "@/lib/incident-ui";
import { SERVICE_HEALTH_LABEL, type ServiceItem } from "./types";

export function ServiceRow({
  service,
  incidentCount,
  activeCount,
  selected,
  onSelect,
}: {
  service: ServiceItem;
  incidentCount?: number;
  activeCount?: number;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <li className="atlas-row" data-selected={selected} data-service-id={service.id}>
      <div className="atlas-row-identity">
        <h3>
          <button
            id={`atlas-service-${service.id}`}
            type="button"
            className="atlas-row-select"
            aria-expanded={selected}
            aria-controls={selected ? "atlas-service-inspector" : undefined}
            onClick={onSelect}
          >
            {service.name}
            <ArrowUpRight size={15} aria-hidden="true" />
          </button>
        </h3>
        <code>{service.slug}</code>
      </div>
      <div className="atlas-row-state">
        <span className="atlas-health">
          <i data-signal={service.healthStatus} aria-hidden="true" />
          {SERVICE_HEALTH_LABEL[service.healthStatus]}
        </span>
        <span className="atlas-criticality" data-signal={service.criticality}>
          <span className="sr-only">Prioritas </span>
          {service.criticality}
        </span>
      </div>
      <div className="atlas-row-endpoint">
        <code>{service.endpointPath}</code>
        <time dateTime={new Date(service.updatedAt).toJSON() ?? undefined}>
          Diperbarui {formatTimestamp(service.updatedAt)}
        </time>
      </div>
      <div className="atlas-row-incidents">
        {activeCount ? (
          <strong className="atlas-active-count">{activeCount} aktif</strong>
        ) : null}
        <span>
          {incidentCount === undefined
            ? "Belum tersedia"
            : incidentCount === 0
              ? "Tanpa insiden"
              : `${incidentCount} insiden sepanjang waktu`}
        </span>
      </div>
    </li>
  );
}
