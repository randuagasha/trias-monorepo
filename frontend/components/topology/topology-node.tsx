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
  primary?: boolean;
  position?: Point;
  radius?: number;
  labelWidth: number;
  onSelect: () => void;
  onExplore: (active: boolean) => void;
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
  primary,
  position,
  radius,
  labelWidth,
  onSelect,
  onExplore,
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
      data-primary={primary}
      style={
        position &&
        ({
          left: position.x,
          top: position.y,
          "--node-size": radius ? `${radius * 2}px` : undefined,
          "--node-label-width": `${labelWidth}px`,
        } as CSSProperties)
      }
      onClick={onSelect}
      onPointerEnter={(event) => {
        if (event.pointerType !== "touch") onExplore(true);
      }}
      onPointerLeave={() => onExplore(false)}
      onFocus={(event) => {
        if (event.currentTarget.matches(":focus-visible")) onExplore(true);
      }}
      onBlur={() => onExplore(false)}
    >
      <span className="topology-orb" aria-hidden="true">
        <span className="topology-node-face">
          <svg className="topology-orb-optics" viewBox="0 0 100 100" fill="none">
            <circle cx="50" cy="50" r="45.5" className="topology-orb-rim" />
            <path d="M16 44A35 35 0 0 1 48 15" className="topology-orb-highlight" />
            <path d="M60 88A40 40 0 0 0 87 64" className="topology-orb-reflection" />
          </svg>
          <Icon
            className="topology-orb-icon"
            size={kind === "service" ? 23 : 16}
            strokeWidth={1.55}
          />
          <i />
        </span>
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
  radius,
  labelWidth,
  onSelect,
  onExplore,
}: {
  incident: TopologyIncident;
  emphasis: NodeEmphasis;
  position: Point;
  radius: number;
  labelWidth: number;
  onSelect: () => void;
  onExplore: (active: boolean) => void;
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
      radius={radius}
      labelWidth={labelWidth}
      onSelect={onSelect}
      onExplore={onExplore}
    />
  );
}
