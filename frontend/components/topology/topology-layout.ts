import type { ServiceGroup } from "./topology-data";

const INSET = 12;
const CLEARANCE = 14;
const INCIDENT_RADIUS = 17;

interface Point { x: number; y: number }
interface Frame extends Point { width: number; height: number }

interface Cluster extends Frame {
  service: Point;
  radius: number;
  incidentPoints: Map<string, Point>;
  mirrored: boolean;
}

const anchors = [
  [.06, .10], [.62, .04], [.94, .43], [.18, .72], [.64, .65], [.35, .22], [.86, .86], [.45, .50],
];

function firstFreeY(x: number, y: number, width: number, height: number, placed: Frame[]) {
  for (const other of placed) {
    if (x >= other.x + other.width + CLEARANCE || x + width + CLEARANCE <= other.x) continue;
    if (y >= other.y + other.height + CLEARANCE || y + height + CLEARANCE <= other.y) continue;
    y = other.y + other.height + CLEARANCE;
  }
  return y;
}

export function layoutTopology(groups: ServiceGroup[], boardWidth: number) {
  const clusters = new Map<string, Cluster>();
  const placed: Frame[] = [];
  const compact = boardWidth < 680;
  let boardBottom = INSET;

  for (const [index, { service, incidents }] of groups.entries()) {
    const linked = incidents.length > 0;
    const radius = { P0: 31, P1: 28, P2: 26, P3: 24 }[service.criticality];
    const width = linked ? (compact ? 273 : 339) : 146;
    const height = linked ? Math.max(158, (incidents.length - 1) * 54 + 74) : 151;
    const [anchorX, anchorY] = anchors[index % anchors.length];
    const maxX = Math.max(INSET, boardWidth - width - INSET);
    const preferredX = INSET + (maxX - INSET) * anchorX;
    const preferredY = INSET + anchorY * (boardWidth < 450 ? 140 : 380)
      + Math.floor(index / anchors.length) * 240;
    const candidates = new Set([INSET, maxX, preferredX]);
    for (const previous of placed) {
      candidates.add(Math.max(INSET, Math.min(maxX, previous.x - width - CLEARANCE)));
      candidates.add(Math.max(INSET, Math.min(maxX, previous.x + previous.width + CLEARANCE)));
    }

    let best = { x: INSET, y: boardBottom + CLEARANCE };
    let bestScore = Infinity;
    const topToBottom = [...placed].sort((a, b) => a.y - b.y);
    for (const x of candidates) {
      for (const start of [preferredY, INSET]) {
        const y = firstFreeY(x, start, width, height, topToBottom);
        const score = Math.abs(x - preferredX) * .52 + Math.abs(y - preferredY)
          + Math.max(0, y + height - boardBottom) * .13;
        if (score >= bestScore) continue;
        best = { x, y };
        bestScore = score;
      }
    }

    const frame = { ...best, width, height };
    const mirrored = linked && (boardWidth < 450 ? index % 2 === 1 : frame.x + width / 2 > boardWidth * .6);
    const coreX = linked ? (compact ? 59 : 72) : width / 2;
    const servicePoint = {
      x: mirrored ? width - coreX : coreX,
      y: linked ? Math.min(46 + (incidents.length - 1) * 23, height - 104) : 44,
    };
    const incidentPoints = new Map(incidents.map((incident, branch) => {
      const angle = incidents.length === 1 ? 0 : (branch / (incidents.length - 1) * 2 - 1) * 1.33;
      const x = coreX + (compact ? 85 : 105) + (compact ? 13 : 27) * Math.cos(angle);
      return [incident.id, { x: mirrored ? width - x : x, y: 32 + branch * 54 }];
    }));
    clusters.set(service.id, { ...frame, service: servicePoint, radius, incidentPoints, mirrored });
    placed.push(frame);
    boardBottom = Math.max(boardBottom, frame.y + height);
  }

  return { clusters, height: boardBottom + INSET };
}

export function relationshipPath(service: Point, radius: number, incident: Point, compact: boolean) {
  const side = Math.sign(incident.x - service.x);
  const direction = Math.sign(incident.y - service.y);
  const start = service.x + side * radius;
  const end = incident.x - side * INCIDENT_RADIUS;
  const lane = service.x + side * (compact ? 61 : 73);
  const bend = Math.min(8, Math.abs(incident.y - service.y) / 2);
  return `M ${start} ${service.y} H ${lane - side * bend}
    Q ${lane} ${service.y} ${lane} ${service.y + direction * bend}
    V ${incident.y - direction * bend}
    Q ${lane} ${incident.y} ${lane + side * bend} ${incident.y} H ${end}`;
}
