"use client";

import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
} from "react";
import { Focus, Minus, Plus, RotateCcw } from "lucide-react";
import { SEVERITY_BADGE_CLASS } from "@/lib/incident-ui";
import {
  HEALTH_LABEL,
  INCIDENT_STATUS_LABEL,
  type ServiceGroup,
  type TopologyIncident,
  type TopologySelection,
} from "./topology-data";
import { layoutTopology, relationshipPath } from "./topology-layout";

const MAX_ZOOM = 2;
const NODE_DRAG_THRESHOLD = 7;

export function IncidentNode({
  incident,
  selected,
  related,
  position,
  mirrored,
  onSelect,
}: {
  incident: TopologyIncident;
  selected: boolean;
  related?: boolean;
  position?: { x: number; y: number };
  mirrored?: boolean;
  onSelect: () => void;
}) {
  const status = INCIDENT_STATUS_LABEL[incident.status];
  const label = `${incident.code} · ${incident.severity} · ${status}`;
  return (
    <button
      type="button"
      className="topology-incident-node"
      aria-pressed={selected}
      aria-label={label}
      title={label}
      data-related={related}
      data-mirrored={mirrored}
      data-incident-id={incident.id}
      onClick={onSelect}
      style={position && { left: position.x, top: position.y }}
    >
      <span
        className={`topology-incident-face ${SEVERITY_BADGE_CLASS[incident.severity]}`}
        aria-hidden="true"
      >
        {incident.severity}
      </span>
      <span className="topology-incident-label" aria-hidden="true">
        <strong>{incident.code}</strong>
        <span className="topology-node-detail">{status}</span>
      </span>
    </button>
  );
}

export function TopologyMap({
  groups,
  layoutGroups,
  selection,
  onSelect,
  fallback,
}: {
  groups: ServiceGroup[];
  layoutGroups: ServiceGroup[];
  selection: TopologySelection | null;
  onSelect: (node: TopologySelection) => void;
  fallback: ReactNode;
}) {
  const viewport = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; x: number; y: number; left: number; top: number } | null>(
    null,
  );
  const nodePress = useRef<{ id: number; x: number; y: number; moved: boolean } | null>(null);
  const previousHome = useRef<{ view: HTMLDivElement; left: number; top: number } | null>(null);
  const nextScroll = useRef<{ left: number; top: number } | null>(null);
  const [dragging, setDragging] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const boardWidth = Math.max(297, size.width);
  const { clusters, height: boardHeight } = useMemo(
    () => layoutTopology(layoutGroups, boardWidth),
    [layoutGroups, boardWidth],
  );
  const homeLeft = Math.round(size.width * 0.4);
  const homeTop = Math.round(size.height * 0.4);
  const worldWidth = Math.max(size.width, boardWidth * zoom) + 2 * homeLeft;
  const worldHeight = Math.max(size.height, boardHeight * zoom) + 2 * homeTop;
  const centerX = (worldWidth - boardWidth * zoom) / 2;
  const centerY = (worldHeight - boardHeight * zoom) / 2;
  const hasNodes = groups.length > 0;
  const fitZoom =
    size.height && size.width
      ? Math.min(1, size.width / boardWidth, size.height / boardHeight)
      : 1;
  const minZoom = Math.min(0.3, fitZoom);
  const visibleServices = groups.map(({ service }) => service.id).join(",");

  useEffect(() => {
    const view = viewport.current;
    if (!view) return;
    const measure = () => {
      const width = view.clientWidth;
      const height = view.clientHeight;
      setSize((current) =>
        current.width === width && current.height === height ? current : { width, height },
      );
    };
    const observer = new ResizeObserver(measure);
    observer.observe(view);
    measure();
    return () => observer.disconnect();
  }, [hasNodes]);

  useEffect(() => {
    if (!visibleServices) return;
    const view = viewport.current;
    if (!view) return;
    const bounds = view.getBoundingClientRect();
    const nodes = Array.from(view.querySelectorAll<HTMLElement>(".topology-service-node"));
    const positions = nodes.map((node) => node.getBoundingClientRect());
    if (
      positions.some(
        ({ left, right, top, bottom }) =>
          left < bounds.right &&
          right > bounds.left &&
          top < bounds.bottom &&
          bottom > bounds.top,
      )
    )
      return;
    const first = positions[0];
    if (first) view.scrollBy(first.left - bounds.left - 20, first.top - bounds.top - 20);
  }, [visibleServices]);

  useLayoutEffect(() => {
    const view = viewport.current;
    if (!view) {
      previousHome.current = null;
      return;
    }
    if (!homeLeft || !homeTop) return;
    const oldHome = previousHome.current;
    if (nextScroll.current) {
      view.scrollTo(nextScroll.current);
    } else if (oldHome?.view === view) {
      view.scrollBy(homeLeft - oldHome.left, homeTop - oldHome.top);
    } else {
      view.scrollTo(homeLeft, homeTop);
    }
    nextScroll.current = null;
    previousHome.current = { view, left: homeLeft, top: homeTop };
  }, [hasNodes, homeLeft, homeTop, zoom]);

  function changeZoom(target: number, reset = false) {
    const view = viewport.current;
    if (!view) return;
    const nextZoom = Math.max(minZoom, Math.min(MAX_ZOOM, target));
    if (nextZoom === zoom) {
      if (reset) view.scrollTo(homeLeft, homeTop);
      return;
    }
    const x = (view.scrollLeft + size.width / 2 - centerX) / zoom;
    const y = (view.scrollTop + size.height / 2 - centerY) / zoom;
    const offsetX = homeLeft + Math.max(0, (size.width - boardWidth * nextZoom) / 2);
    const offsetY = homeTop + Math.max(0, (size.height - boardHeight * nextZoom) / 2);
    nextScroll.current = reset
      ? { left: homeLeft, top: homeTop }
      : {
          left: x * nextZoom + offsetX - size.width / 2,
          top: y * nextZoom + offsetY - size.height / 2,
        };
    setZoom(nextZoom);
  }

  function fitBoard() {
    changeZoom(fitZoom, true);
  }

  function startPointer(event: PointerEvent<HTMLDivElement>) {
    if (!event.isPrimary || event.button !== 0 || !(event.target instanceof Element)) return;
    nodePress.current = null;
    if (event.pointerType !== "mouse") return;
    const start = { id: event.pointerId, x: event.clientX, y: event.clientY };
    if (event.target.closest("button")) {
      nodePress.current = { ...start, moved: false };
      return;
    }
    const view = event.currentTarget;
    const bounds = view.getBoundingClientRect();
    if (
      event.clientX >= bounds.left + view.clientWidth ||
      event.clientY >= bounds.top + view.clientHeight
    )
      return;
    event.preventDefault();
    view.focus({ preventScroll: true });
    view.setPointerCapture(event.pointerId);
    drag.current = {
      ...start,
      left: view.scrollLeft,
      top: view.scrollTop,
    };
    setDragging(true);
  }

  function trackNodeMovement(event: PointerEvent<HTMLDivElement>) {
    const press = nodePress.current;
    if (press?.id === event.pointerId && !press.moved) {
      press.moved =
        Math.hypot(event.clientX - press.x, event.clientY - press.y) >= NODE_DRAG_THRESHOLD;
    }
  }

  function movePointer(event: PointerEvent<HTMLDivElement>) {
    trackNodeMovement(event);
    const start = drag.current;
    if (!start || start.id !== event.pointerId) return;
    if (!(event.buttons & 1)) {
      endPan(event);
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
      return;
    }
    event.currentTarget.scrollTo(
      start.left + start.x - event.clientX,
      start.top + start.y - event.clientY,
    );
  }

  function endPan(event: PointerEvent<HTMLDivElement>) {
    if (drag.current?.id !== event.pointerId) return;
    drag.current = null;
    setDragging(false);
  }

  function finishPointer(event: PointerEvent<HTMLDivElement>) {
    trackNodeMovement(event);
    endPan(event);
  }

  function cancelPointer(event: PointerEvent<HTMLDivElement>) {
    if (nodePress.current?.id === event.pointerId) nodePress.current = null;
    endPan(event);
  }

  function guardNodeClick(event: MouseEvent<HTMLDivElement>) {
    const draggedNode = nodePress.current?.moved;
    nodePress.current = null;
    if (!draggedNode || event.detail === 0) return;
    event.preventDefault();
    event.stopPropagation();
  }

  function handleMapKeys(event: KeyboardEvent<HTMLDivElement>) {
    if (event.target !== event.currentTarget) return;
    switch (event.key) {
      case "+":
      case "=":
        changeZoom(zoom + 0.2);
        break;
      case "-":
        changeZoom(zoom - 0.2);
        break;
      case "0":
        fitBoard();
        break;
      default:
        return;
    }
    event.preventDefault();
  }

  return (
    <section className="topology-map" aria-labelledby="topology-map-heading">
      <div className="topology-map-header">
        <h2 id="topology-map-heading">Peta layanan</h2>
        <div className="topology-map-controls" role="group" aria-label="Kontrol tampilan peta">
          <button
            type="button"
            aria-label="Perkecil peta"
            title="Perkecil peta"
            disabled={!hasNodes || zoom <= minZoom}
            onClick={() => changeZoom(zoom - 0.2)}
          >
            <Minus size={16} aria-hidden="true" />
          </button>
          <output aria-label="Skala peta">{Math.round(zoom * 100)}%</output>
          <button
            type="button"
            aria-label="Perbesar peta"
            title="Perbesar peta"
            disabled={!hasNodes || zoom >= MAX_ZOOM}
            onClick={() => changeZoom(zoom + 0.2)}
          >
            <Plus size={16} aria-hidden="true" />
          </button>
          <button
            type="button"
            disabled={!hasNodes}
            onClick={fitBoard}
            title="Muat seluruh peta"
          >
            <Focus size={16} aria-hidden="true" /> <span>Muat semua</span>
          </button>
          <button
            type="button"
            aria-label="Reset tampilan peta"
            title="Reset tampilan peta"
            disabled={!hasNodes}
            onClick={() => changeZoom(1, true)}
          >
            <RotateCcw size={15} aria-hidden="true" />
          </button>
        </div>
      </div>
      {hasNodes ? (
        <div
          ref={viewport}
          className="topology-viewport"
          data-dragging={dragging}
          role="region"
          aria-label="Kanvas peta layanan"
          aria-describedby="topology-map-help"
          tabIndex={0}
          onPointerDown={startPointer}
          onPointerMove={movePointer}
          onPointerUp={finishPointer}
          onPointerCancel={cancelPointer}
          onLostPointerCapture={endPan}
          onClickCapture={guardNodeClick}
          onKeyDown={handleMapKeys}
        >
          <div className="topology-world" style={{ width: worldWidth, height: worldHeight }}>
            <div
              className="topology-board"
              data-compact={boardWidth < 680}
              data-overview={zoom < 0.58}
              data-focused={Boolean(selection)}
              style={{
                width: boardWidth,
                height: boardHeight,
                left: centerX,
                top: centerY,
                transform: `scale(${zoom})`,
              }}
            >
              {groups.map(({ service, incidents, totalIncidents }) => {
                const cluster = clusters.get(service.id);
                if (!cluster) return null;
                const selectedService =
                  selection?.kind === "service" && selection.id === service.id;
                const relatedService =
                  selection?.kind === "incident" &&
                  incidents.some(({ id }) => id === selection.id);
                const count =
                  totalIncidents === undefined
                    ? "Relasi belum tersedia"
                    : totalIncidents === 0
                      ? "Tanpa insiden"
                      : incidents.length === totalIncidents
                        ? `${totalIncidents} insiden`
                        : `${incidents.length} dari ${totalIncidents} insiden`;
                const label = `${service.name} · ${HEALTH_LABEL[service.healthStatus]} · ${service.criticality} · ${count}`;
                return (
                  <div
                    className="topology-service-group"
                    key={service.id}
                    data-service-group={service.id}
                    style={{
                      left: cluster.x,
                      top: cluster.y,
                      width: cluster.width,
                      height: cluster.height,
                    }}
                  >
                    {incidents.length > 0 && (
                      <svg
                        className="topology-edges"
                        aria-hidden="true"
                        width={cluster.width}
                        height={cluster.height}
                      >
                        {incidents.map((incident) => {
                          const point = cluster.incidentPoints.get(incident.id);
                          return (
                            point && (
                              <path
                                key={incident.id}
                                data-incident-link={incident.id}
                                data-related={
                                  selectedService ||
                                  (relatedService && selection?.id === incident.id)
                                }
                                d={relationshipPath(
                                  cluster.service,
                                  cluster.radius,
                                  point,
                                  boardWidth < 680,
                                )}
                              />
                            )
                          );
                        })}
                      </svg>
                    )}
                    <button
                      type="button"
                      className="topology-service-node"
                      aria-pressed={selectedService}
                      aria-label={label}
                      title={label}
                      data-related={relatedService}
                      data-health={service.healthStatus}
                      data-service-id={service.id}
                      data-linked={Boolean(totalIncidents)}
                      style={
                        {
                          left: cluster.service.x,
                          top: cluster.service.y,
                          "--node-size": `${cluster.radius * 2}px`,
                        } as CSSProperties
                      }
                      onClick={() => onSelect({ kind: "service", id: service.id })}
                    >
                      <span className="topology-service-mark" aria-hidden="true">
                        {service.criticality}
                      </span>
                      <span className="topology-service-label" aria-hidden="true">
                        <strong>{service.name}</strong>
                        <span className="topology-node-detail">
                          {HEALTH_LABEL[service.healthStatus]}
                        </span>
                        <span className="topology-node-detail topology-node-count">
                          {count}
                        </span>
                      </span>
                    </button>
                    {incidents.length > 0 && (
                      <div role="group" aria-label={`Insiden terkait ${service.name}`}>
                        {incidents.map((incident) => {
                          const point = cluster.incidentPoints.get(incident.id);
                          return (
                            point && (
                              <IncidentNode
                                key={incident.id}
                                incident={incident}
                                selected={relatedService && selection?.id === incident.id}
                                related={selectedService}
                                position={point}
                                mirrored={cluster.mirrored}
                                onSelect={() => onSelect({ kind: "incident", id: incident.id })}
                              />
                            )
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      ) : (
        <div className="topology-map-state">{fallback}</div>
      )}
      <div className="topology-map-footer">
        <span className="topology-edge-key">
          <i aria-hidden="true" /> Insiden → layanan terdampak
        </span>
        {hasNodes && (
          <span id="topology-map-help">
            {zoom < 0.58
              ? "Perbesar peta untuk membaca semua label."
              : "Geser kanvas atau fokuskan dan gunakan tombol panah."}
          </span>
        )}
      </div>
    </section>
  );
}
