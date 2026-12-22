import { PanelLeftClose, PanelLeftOpen, Server, TriangleAlert } from "lucide-react";
import {
  HEALTH_LABEL,
  INCIDENT_STATUS_LABEL,
  type ServiceGroup,
  type TopologyIncident,
  type TopologySelection,
} from "./topology-data";

type Category = "service" | "incident";

export function TopologyResourcePanel({
  groups,
  incidents,
  unplaced,
  category,
  open,
  serviceCount,
  incidentCount,
  onToggle,
  onCategory,
  selection,
  onSelect,
}: {
  groups: ServiceGroup[];
  incidents: TopologyIncident[];
  unplaced: TopologyIncident[];
  category: Category | null;
  open: boolean;
  serviceCount?: number;
  incidentCount?: number;
  onToggle: () => void;
  onCategory: (category: Category) => void;
  selection: TopologySelection | null;
  onSelect: (selection: TopologySelection) => void;
}) {
  const unplacedIds = new Set(unplaced.map(({ id }) => id));
  const Collapse = open ? PanelLeftClose : PanelLeftOpen;
  const collapseLabel = open ? "Ciutkan sumber daya" : "Buka sumber daya";
  return (
    <aside className="topology-resources" aria-label="Sumber daya topologi">
      <div className="topology-resources-header">
        {open && <h2>Sumber daya</h2>}
        <button
          className="topology-canvas-button"
          type="button"
          onClick={onToggle}
          aria-controls="topology-resource-content"
          aria-expanded={open}
          aria-label={collapseLabel}
          title={collapseLabel}
        >
          <Collapse size={17} aria-hidden="true" />
        </button>
      </div>
      <div className="topology-resource-content" id="topology-resource-content" hidden={!open}>
        <div className="topology-categories">
          <button
            type="button"
            onClick={() => onCategory("service")}
            aria-pressed={category === "service"}
          >
            <Server size={15} aria-hidden="true" />
            <span>Layanan</span>
            <strong>{serviceCount ?? "—"}</strong>
          </button>
          <button
            type="button"
            onClick={() => onCategory("incident")}
            aria-pressed={category === "incident"}
          >
            <TriangleAlert size={15} aria-hidden="true" />
            <span>Insiden</span>
            <strong>{incidentCount ?? "—"}</strong>
          </button>
        </div>
        <div className="topology-resource-list">
          {category === "incident" ? (
            incidents.length ? (
              <ul aria-label="Insiden yang terlihat">
                {incidents.map((incident) => (
                  <li key={incident.id}>
                    <button
                      type="button"
                      aria-pressed={selection?.kind === "incident" && selection.id === incident.id}
                      onClick={() => onSelect({ kind: "incident", id: incident.id })}
                    >
                      <span
                        className="topology-resource-mark"
                        data-tone={incident.severity}
                        aria-hidden="true"
                      />
                      <span>
                        <strong>{incident.code}</strong>
                        <small>
                          {unplacedIds.has(incident.id)
                            ? "Di luar peta"
                            : INCIDENT_STATUS_LABEL[incident.status]}
                        </small>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p>
                {incidentCount === undefined
                  ? "Data insiden belum tersedia."
                  : "Tidak ada insiden pada hasil ini."}
              </p>
            )
          ) : groups.length ? (
            <ul aria-label="Layanan yang terlihat">
              {groups.map(({ service }) => (
                <li key={service.id}>
                  <button
                    type="button"
                    aria-pressed={selection?.kind === "service" && selection.id === service.id}
                    onClick={() => onSelect({ kind: "service", id: service.id })}
                  >
                    <span
                      className="topology-resource-mark"
                      data-tone={service.healthStatus}
                      aria-hidden="true"
                    />
                    <span>
                      <strong>{service.name}</strong>
                      <small>{HEALTH_LABEL[service.healthStatus]}</small>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p>
              {serviceCount === undefined
                ? "Data layanan belum tersedia."
                : "Tidak ada layanan pada hasil ini."}
            </p>
          )}
        </div>
      </div>
    </aside>
  );
}
