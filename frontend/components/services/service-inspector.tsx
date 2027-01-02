import Link from "next/link";
import { ArrowUpRight, Pencil, X } from "lucide-react";
import { INCIDENT_STATUS_LABEL, formatTimestamp } from "@/lib/incident-ui";
import { SERVICE_HEALTH_LABEL, type ServiceItem } from "./types";
import type { ServiceIncident, ServiceRunbook } from "./registry-context";

export function ServiceInspector({
  service,
  incidents,
  runbooks,
  onClose,
  onEdit,
}: {
  service: ServiceItem;
  incidents: ServiceIncident[] | null | undefined;
  runbooks: ServiceRunbook[] | null | undefined;
  onClose: () => void;
  onEdit?: () => void;
}) {
  return (
    <div className="atlas-inspector-body">
      <header className="atlas-detail-heading">
        <div>
          <span className="atlas-kicker">Detail layanan</span>
          <h2>{service.name}</h2>
          <code>{service.slug}</code>
        </div>
        <button
          type="button"
          className="atlas-icon-button"
          onClick={onClose}
          aria-label="Tutup detail layanan"
        >
          <X size={18} aria-hidden="true" />
        </button>
      </header>
      <p className="atlas-description">{service.description}</p>
      <dl className="atlas-detail-facts">
        <div>
          <dt>Kesehatan</dt>
          <dd className="atlas-health">
            <i data-signal={service.healthStatus} aria-hidden="true" />
            {SERVICE_HEALTH_LABEL[service.healthStatus]}
          </dd>
        </div>
        <div>
          <dt>Prioritas layanan</dt>
          <dd>{service.criticality}</dd>
        </div>
        <div>
          <dt>Endpoint</dt>
          <dd>
            <code>{service.endpointPath}</code>
          </dd>
        </div>
        <div>
          <dt>Diperbarui</dt>
          <dd>{formatTimestamp(service.updatedAt)}</dd>
        </div>
      </dl>
      {onEdit && (
        <button type="button" className="atlas-button" onClick={onEdit}>
          <Pencil size={15} aria-hidden="true" /> Ubah layanan
        </button>
      )}

      <section className="atlas-detail-section" aria-label="Insiden terkait">
        <h3>Insiden terkait</h3>
        {!incidents?.length ? (
          <p>
            {incidents === undefined
              ? "Memuat insiden…"
              : incidents === null
                ? "Data insiden tidak dapat dimuat."
                : "Belum ada insiden tercatat."}
          </p>
        ) : (
          <ul className="atlas-context-list">
            {incidents.map((incident) => (
              <li key={incident.id}>
                <Link href={`/incidents/${incident.id}`} className="atlas-incident-link">
                  <span className="atlas-kicker">
                    {incident.code} · {incident.severity}{" · "}
                    {INCIDENT_STATUS_LABEL[incident.status]}
                  </span>
                  <strong>{incident.title}</strong>
                  <time dateTime={new Date(incident.createdAt).toJSON() ?? undefined}>
                    {formatTimestamp(incident.createdAt)}
                  </time>
                  <ArrowUpRight size={14} aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
      {Boolean(runbooks?.length) && (
        <section className="atlas-detail-section" aria-label="Runbook terkait">
          <h3>Runbook terkait</h3>
          <ul className="atlas-context-list">
            {runbooks?.map((runbook) => (
              <li key={runbook.id}>
                <details>
                  <summary>{runbook.title}</summary>
                  <p>{runbook.rootCauseSummary}</p>
                </details>
              </li>
            ))}
          </ul>
          <Link href="/runbooks" className="atlas-text-link">
            Buka katalog runbook <ArrowUpRight size={14} aria-hidden="true" />
          </Link>
        </section>
      )}
      {runbooks === null && <p className="atlas-kicker">Data runbook tidak dapat dimuat.</p>}
    </div>
  );
}
