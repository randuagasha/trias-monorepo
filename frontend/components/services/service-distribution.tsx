import { SERVICE_HEALTH_LABEL, type ServiceItem } from "./types";

export function ServiceDistribution({ services, pending, associated }: {
  services: ServiceItem[];
  pending: boolean;
  associated: number | undefined;
}) {
  return (
    <dl className="atlas-summary" aria-label="Ringkasan seluruh registry">
      <div className="atlas-total"><dt>Layanan terdaftar</dt><dd>{pending ? "—" : services.length}</dd></div>
      <div className="atlas-summary-health">
        <dt>Kesehatan layanan</dt>
        <dd>
          {Object.entries(SERVICE_HEALTH_LABEL).map(([status, label]) => (
            <span key={status}>
              <i data-signal={status} aria-hidden="true" />
              <strong>{pending ? "—" : services.filter((service) => service.healthStatus === status).length}</strong> {label}
            </span>
          ))}
        </dd>
      </div>
      <div><dt>Kritikalitas P0</dt><dd>{pending ? "—" : services.filter(({ criticality }) => criticality === "P0").length}</dd></div>
      <div><dt>Layanan dengan insiden</dt><dd>{pending ? "—" : associated ?? "—"}</dd></div>
    </dl>
  );
}
