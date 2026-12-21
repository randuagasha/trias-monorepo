import { ArrowUpRight } from "lucide-react";
import { formatTimestamp } from "@/lib/incident-ui";
import type { ServiceItem } from "./types";

const HEALTH_LABEL = {
  OPERATIONAL: "Operasional",
  DEGRADED: "Terdegradasi",
  OUTAGE: "Tidak tersedia",
} satisfies Record<ServiceItem["healthStatus"], string>;

export function ServiceRow({ service, index, isTechLead, selected, onEdit }: {
  service: ServiceItem;
  index: number;
  isTechLead: boolean;
  selected: boolean;
  onEdit: () => void;
}) {
  return (
    <li className="atlas-row" data-selected={selected} data-criticality={service.criticality}>
      <div className="atlas-row-index">
        <span aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>
        <strong className="atlas-criticality" data-signal={service.criticality}>
          <span className="sr-only">Kritikalitas </span>{service.criticality}
        </strong>
      </div>

      <div className="atlas-row-body">
        <h3>{service.name}</h3>
        <p>{service.description}</p>
        <dl className="atlas-row-metadata">
          <div><dt>Slug</dt><dd><code>{service.slug}</code></dd></div>
          <div><dt>Endpoint</dt><dd><code>{service.endpointPath}</code></dd></div>
        </dl>
      </div>

      <div className="atlas-row-status">
        <span className="atlas-health">
          <i data-signal={service.healthStatus} aria-hidden="true" />
          {HEALTH_LABEL[service.healthStatus]}
        </span>
        <span className="atlas-updated">Diperbarui {formatTimestamp(service.updatedAt)}</span>
        {isTechLead && (
          <button
            id={`atlas-edit-${service.id}`}
            type="button"
            className="atlas-row-edit"
            onClick={onEdit}
            aria-label={`Edit ${service.name}`}
            aria-expanded={selected}
            aria-controls={selected ? "atlas-service-inspector" : undefined}
          >
            {selected ? "Sedang diedit" : "Edit"} <ArrowUpRight size={14} aria-hidden="true" />
          </button>
        )}
      </div>
    </li>
  );
}
