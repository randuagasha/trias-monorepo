import type { CSSProperties } from "react";
import { Server, TriangleAlert } from "lucide-react";
import { INCIDENT_STATUS_LABEL, type TopologyIncident } from "./topology-data";
import type { Point } from "./topology-layout";

export type NodeEmphasis = "normal" | "selected" | "related" | "muted";

interface NodeProps {
  kind: "service" | "incident";
  id: string;
  label: string;
  title: string;
  detail: string;
  tone: string;
  emphasis: NodeEmphasis;
  affected?: boolean;
  position?: Point;
  radius?: number;
  onSelect: () => void;
}

export function TopologyNode({
  kind,
  id,
  label,
  title,
  detail,
  tone,
  emphasis,
  affected,
  position,
  radius,
  onSelect,
}: NodeProps) {
  const Icon = kind === "service" ? Server : TriangleAlert;
  const description = `${title} · ${detail}`;

  return (
    <button
      type="button"
      className="topology-node"
      aria-pressed={emphasis === "selected"}
      aria-label={description}
      title={description}
      data-kind={kind}
      data-node-id={id}
      data-emphasis={emphasis}
      data-tone={tone}
      data-affected={affected}
      style={
        position &&
        ({
          left: position.x,
          top: position.y,
          "--node-size": radius ? `${radius * 2}px` : undefined,
        } as CSSProperties)
      }
      onClick={onSelect}
    >
      <span className="topology-node-face" aria-hidden="true">
        <Icon size={kind === "service" ? 21 : 15} strokeWidth={1.6} />
        <i />
      </span>
      <span className="topology-node-label" aria-hidden="true">
        {label}
      </span>
    </button>
  );
}

export function IncidentNode({
  incident,
  emphasis,
  position,
  onSelect,
}: {
  incident: TopologyIncident;
  emphasis: NodeEmphasis;
  position?: Point;
  onSelect: () => void;
}) {
  return (
    <TopologyNode
      kind="incident"
      id={incident.id}
      label={incident.code}
      title={`${incident.code} · ${incident.title}`}
      detail={`${incident.severity} · ${INCIDENT_STATUS_LABEL[incident.status]}`}
      tone={incident.severity}
      emphasis={emphasis}
      position={position}
      onSelect={onSelect}
    />
  );
}
