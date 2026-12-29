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

interface Footprint {
  point: Point;
  radius: number;
  labelWidth: number;
  labelHeight?: number;
}

export interface TopologyCluster {
  service: Point;
  radius: number;
  labelWidth: number;
  incidents: Map<string, Footprint>;
  primary: boolean;
}

const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
const CELL = 116;
const GAP = 10;
const PRIORITY = { P0: 0, P1: 1, P2: 2, P3: 3 };
const SERVICE_RADII = [38, 34, 30, 27];
const INCIDENT_RADII = [24, 22, 20, 18];
const PAINT_MARGIN = 10;

function footprint(point: Point, radius: number, label: string, maxWidth: number): Footprint {
  return { point, radius, labelWidth: Math.min(maxWidth, Math.max(40, label.length * 8.4 + 12)) };
}

function boundsOf({ point, radius, labelWidth, labelHeight = 30 }: Footprint, offset: Point): GraphBounds {
  const x = point.x + offset.x;
  const y = point.y + offset.y;
  const half = Math.max(radius, labelWidth / 2);
  return { left: x - half, right: x + half, top: y - radius, bottom: y + radius + labelHeight };
}

const ORIGIN = { x: 0, y: 0 };

export function graphBounds(nodes: Footprint[]): GraphBounds | undefined {
  if (!nodes.length) return;
  let left = Infinity,
    right = -Infinity,
    top = Infinity,
    bottom = -Infinity;
  for (const node of nodes) {
    const bounds = boundsOf(node, ORIGIN);
    left = Math.min(left, bounds.left);
    right = Math.max(right, bounds.right);
    top = Math.min(top, bounds.top);
    bottom = Math.max(bottom, bounds.bottom);
  }
  return {
    left: left - PAINT_MARGIN,
    right: right + PAINT_MARGIN,
    top: top - PAINT_MARGIN,
    bottom: bottom + PAINT_MARGIN,
  };
}

function grid() {
  const cells = new Map<string, GraphBounds[]>();

  function* keys(box: GraphBounds, margin: number) {
    for (
      let x = Math.floor((box.left - margin) / CELL);
      x <= Math.floor((box.right + margin) / CELL);
      x++
    ) {
      for (
        let y = Math.floor((box.top - margin) / CELL);
        y <= Math.floor((box.bottom + margin) / CELL);
        y++
      ) {
        yield x + ":" + y;
      }
    }
  }

  return {
    occupied(box: GraphBounds) {
      for (const key of keys(box, GAP)) {
        if (
          cells
            .get(key)
            ?.some(
              (other) =>
                box.left < other.right + GAP &&
                box.right + GAP > other.left &&
                box.top < other.bottom + GAP &&
                box.bottom + GAP > other.top,
            )
        )
          return true;
      }
      return false;
    },
    place(box: GraphBounds) {
      for (const key of keys(box, 0)) {
        const group = cells.get(key);
        if (group) group.push(box);
        else cells.set(key, [box]);
      }
    },
  };
}

function spreadIncidents(group: ServiceGroup, root: Footprint, phase: number) {
  const occupied = grid();
  occupied.place(boundsOf(root, ORIGIN));
  const points = new Map<string, Footprint>();
  const ordered = [...group.incidents].sort(
    (a, b) => PRIORITY[a.severity] - PRIORITY[b.severity] || a.id.localeCompare(b.id),
  );

  ordered.forEach((incident, index) => {
    const angle = phase + index * GOLDEN_ANGLE + Math.sin(index * 2.7) * 0.16;
    const radius = INCIDENT_RADII[PRIORITY[incident.severity]];
    let distance = root.radius + 77 + 57 * (Math.sqrt(index + 1) - 1) + (index % 3) * 8;
    let node: Footprint;
    let box: GraphBounds;
    do {
      node = footprint(
        { x: distance * Math.cos(angle), y: distance * Math.sin(angle) },
        radius,
        incident.code,
        106,
      );
      box = boundsOf(node, ORIGIN);
      distance += 20;
    } while (occupied.occupied(box));
    occupied.place(box);
    points.set(incident.id, node);
  });
  return points;
}

export function layoutTopology(groups: ServiceGroup[], narrow = false) {
  const ordered = [...groups].sort(
    (a, b) =>
      b.incidents.length - a.incidents.length ||
      PRIORITY[a.service.criticality] - PRIORITY[b.service.criticality] ||
      a.service.id.localeCompare(b.service.id),
  );
  const occupied = grid();
  const blockedSlots = new Set<number>();
  const minimumHub = { point: ORIGIN, radius: SERVICE_RADII[3], labelWidth: 40 };
  const clusters = new Map<string, TopologyCluster>();

  for (const [index, group] of ordered.entries()) {
    const primary = index === 0 && group.incidents.length > 0;
    const radius =
      SERVICE_RADII[PRIORITY[group.service.criticality]] +
      Math.min(14, group.incidents.length * 2) +
      (primary ? 13 : 0);
    const root = footprint(ORIGIN, radius, group.service.name, 154);
    // Reserve two lines for a service name when the map fits a portrait screen.
    const hub = narrow ? { ...root, labelWidth: 336, labelHeight: 120 } : root;
    const incidents = spreadIncidents(group, hub, -0.88 + index * 0.69);
    const local = [hub, ...incidents.values()];
    let center = ORIGIN;
    if (index > 0) {
      // Pack actual node and label footprints instead of reserving a box per component.
      for (let slot = Math.max(1, Math.floor(index * 0.48)); ; slot++) {
        if (blockedSlots.has(slot)) continue;
        const angle = slot * GOLDEN_ANGLE - 1.36;
        const distance = 104 * Math.sqrt(slot);
        center = {
          x: distance * Math.cos(angle),
          y: distance * Math.sin(angle) * (narrow ? 1.75 : 0.84),
        };
        if (occupied.occupied(boundsOf(minimumHub, center))) {
          blockedSlots.add(slot);
          continue;
        }
        if (local.every((node) => !occupied.occupied(boundsOf(node, center)))) break;
      }
    }
    local.forEach((node) => occupied.place(boundsOf(node, center)));
    const translated = new Map(
      [...incidents].map(([id, node]) => [
        id,
        { ...node, point: { x: node.point.x + center.x, y: node.point.y + center.y } },
      ]),
    );
    clusters.set(group.service.id, {
      service: center,
      radius,
      labelWidth: root.labelWidth,
      incidents: translated,
      primary,
    });
  }
  return clusters;
}

export function relationshipPath(
  incident: Footprint,
  service: Point,
  radius: number,
  bend: number,
) {
  const dx = service.x - incident.point.x;
  const dy = service.y - incident.point.y;
  const distance = Math.hypot(dx, dy);
  const x = dx / distance;
  const y = dy / distance;
  const start = {
    x: incident.point.x + x * (incident.radius + 2),
    y: incident.point.y + y * (incident.radius + 2),
  };
  const end = { x: service.x - x * (radius + 5), y: service.y - y * (radius + 5) };
  const span = Math.max(0, distance - incident.radius - radius - 7);
  const curve = Math.min(27, span * 0.24) * bend;
  return `M ${start.x} ${start.y}
    C ${start.x + x * span * 0.31 - y * curve} ${start.y + y * span * 0.31 + x * curve},
      ${end.x - x * span * 0.29 - y * curve * 0.58} ${end.y - y * span * 0.29 + x * curve * 0.58},
      ${end.x} ${end.y}`;
}
