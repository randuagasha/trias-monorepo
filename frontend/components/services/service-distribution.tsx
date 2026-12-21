import type { ServiceItem } from "./types";

const CRITICALITY = ["P0", "P1", "P2", "P3"] as const;
const HEALTH = [
  { key: "OPERATIONAL", label: "Operasional" },
  { key: "DEGRADED", label: "Terdegradasi" },
  { key: "OUTAGE", label: "Tidak tersedia" },
] as const;

function Distribution({ title, bins, pending }: {
  title: string;
  bins: { key: string; label: string; count: number }[];
  pending: boolean;
}) {
  return (
    <section className="atlas-distribution-group" aria-label={title}>
      <h3>{title}</h3>
      <div className="atlas-distribution-bar" aria-hidden="true">
        {!pending && bins.filter(({ count }) => count > 0).map(({ key, count }) => (
          <span key={key} data-signal={key} style={{ flexGrow: count }} />
        ))}
      </div>
      <dl className="atlas-distribution-legend">
        {bins.map(({ key, label, count }) => (
          <div key={key}>
            <dt><span data-signal={key} aria-hidden="true" />{label}</dt>
            <dd>{pending ? "—" : count}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export function ServiceDistribution({ services, pending }: {
  services: ServiceItem[];
  pending: boolean;
}) {
  const criticality = CRITICALITY.map((key) => ({
    key, label: key, count: services.filter((service) => service.criticality === key).length,
  }));
  const health = HEALTH.map(({ key, label }) => ({
    key, label, count: services.filter((service) => service.healthStatus === key).length,
  }));

  return (
    <section className="atlas-distribution" aria-labelledby="atlas-overview-title">
      <h2 id="atlas-overview-title">Distribusi layanan</h2>
      <Distribution title="Kritikalitas" bins={criticality} pending={pending} />
      <Distribution title="Kesehatan layanan" bins={health} pending={pending} />
    </section>
  );
}
