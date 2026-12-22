import type { ServiceGroup } from "./topology-data";

export interface Point {
  x: number;
  y: number;
}
export interface GraphBounds {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

export const INCIDENT_RADIUS = 19;

export interface TopologyCluster {
  service: Point;
  radius: number;
  incidents: Map<string, Point>;
}

const BOARD_WIDTH = 1010;
const INSET = 44;
const GAP = 32;
const SERVICE_RADII = { P0: 33, P1: 30, P2: 28, P3: 26 };

export function layoutTopology(groups: ServiceGroup[]) {
  const clusters = new Map<string, TopologyCluster>();
  let x = INSET;
  let y = INSET;
  let rowHeight = 0;

  for (const [index, { service, incidents }] of groups.entries()) {
    const radius = SERVICE_RADII[service.criticality];
    const slots = Math.min(8, Math.max(incidents.length, 1));
    const rings = Math.ceil(incidents.length / slots);
    const orbit = incidents.length > 1 ? 97 : 86;
    const spread = rings ? orbit + (rings - 1) * 78 : 0;
    const width = incidents.length === 1 ? 246 : Math.max(148, spread * 2 + 112);
    const height = incidents.length === 1 ? 168 : Math.max(140, spread * 2 + 92);

    if (x > INSET && x + width > BOARD_WIDTH) {
      x = INSET + (index % 3) * 18;
      y += rowHeight + GAP;
      rowHeight = 0;
    }

    const lean = index % 2 ? -1 : 1;
    const rise = (index % 3) * 17;
    const core = {
      x: x + width / 2 - (incidents.length === 1 ? lean * 42 : 0),
      y: y + height / 2 + rise - 13,
    };
    const points = new Map<string, Point>();
    incidents.forEach((incident, branch) => {
      const ring = Math.floor(branch / slots);
      const count = Math.min(slots, incidents.length - ring * slots);
      const angle = ((branch % slots) * 2 * Math.PI) / count - (index * 0.71 + ring * 0.29);
      const distance = orbit + ring * 78;
      points.set(
        incident.id,
        incidents.length === 1
          ? { x: core.x + lean * 103, y: core.y + (index % 2 ? 38 : -42) }
          : { x: core.x + distance * Math.cos(angle), y: core.y + distance * Math.sin(angle) },
      );
    });

    clusters.set(service.id, { service: core, radius, incidents: points });
    x += width + GAP;
    rowHeight = Math.max(rowHeight, height + rise);
  }

  return clusters;
}

export function graphBounds(nodes: { point: Point; radius: number }[]): GraphBounds | undefined {
  if (!nodes.length) return;
  let left = Infinity,
    right = -Infinity,
    top = Infinity,
    bottom = -Infinity;
  for (const { point, radius } of nodes) {
    left = Math.min(left, point.x - 62);
    right = Math.max(right, point.x + 62);
    top = Math.min(top, point.y - radius);
    bottom = Math.max(bottom, point.y + radius + 28);
  }
  return { left, right, top, bottom };
}

export function relationshipPath(incident: Point, service: Point, radius: number, bend: number) {
  const dx = service.x - incident.x;
  const dy = service.y - incident.y;
  const distance = Math.hypot(dx, dy);
  const x = dx / distance;
  const y = dy / distance;
  const start = {
    x: incident.x + x * (INCIDENT_RADIUS + 2),
    y: incident.y + y * (INCIDENT_RADIUS + 2),
  };
  const end = { x: service.x - x * (radius + 5), y: service.y - y * (radius + 5) };
  const curve = Math.min(29, distance * 0.2) * bend;
  return `M ${start.x} ${start.y}
    C ${start.x + dx * 0.27 - y * curve} ${start.y + dy * 0.27 + x * curve},
      ${end.x - dx * 0.29 - y * curve} ${end.y - dy * 0.29 + x * curve},
      ${end.x} ${end.y}`;
}
