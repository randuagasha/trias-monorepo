"use client";

import {
  useEffect, useLayoutEffect, useRef, useState,
  type KeyboardEvent, type PointerEvent, type ReactNode,
} from "react";
import { Focus, Minus, Plus, RotateCcw } from "lucide-react";
import { SEVERITY_BADGE_CLASS } from "@/lib/incident-ui";
import {
  HEALTH_LABEL, INCIDENT_STATUS_LABEL,
  type ServiceGroup, type TopologyIncident, type TopologySelection,
} from "./topology-data";

const MAX_ZOOM = 2;

export function IncidentNode({ incident, selected, related, onSelect }: {
  incident: TopologyIncident;
  selected: boolean;
  related?: boolean;
  onSelect: () => void;
}) {
  return (
    <button type="button" className="topology-incident-node" aria-pressed={selected} data-related={related}
      data-incident-id={incident.id} onClick={onSelect}>
      <span className="topology-incident-code">{incident.code}</span>
      <span className={`topology-priority ${SEVERITY_BADGE_CLASS[incident.severity]}`}>{incident.severity}</span>
      <span className="topology-incident-state">{INCIDENT_STATUS_LABEL[incident.status]}</span>
    </button>
  );
}

export function TopologyMap({ groups, selection, onSelect, fallback }: {
  groups: ServiceGroup[];
  selection: TopologySelection | null;
  onSelect: (node: TopologySelection) => void;
  fallback: ReactNode;
}) {
  const viewport = useRef<HTMLDivElement>(null);
  const board = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; x: number; y: number; left: number; top: number } | null>(null);
  const nextScroll = useRef<{ left: number; top: number } | null>(null);
  const [dragging, setDragging] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [size, setSize] = useState({ width: 0, height: 0, boardHeight: 0 });
  const columns = size.width >= 670 ? 3 : size.width >= 440 ? 2 : 1;
  const boardWidth = Math.max(238, size.width);
  const worldWidth = Math.max(size.width, boardWidth * zoom);
  const worldHeight = Math.max(size.height, size.boardHeight * zoom);
  const centerX = (worldWidth - boardWidth * zoom) / 2;
  const centerY = (worldHeight - size.boardHeight * zoom) / 2;
  const hasNodes = groups.length > 0;
  const fitZoom = size.boardHeight && size.width
    ? Math.min(1, size.width / boardWidth, size.height / size.boardHeight) : 1;
  const minZoom = Math.min(.3, fitZoom);

  useEffect(() => {
    const view = viewport.current;
    const scene = board.current;
    if (!view || !scene) return;
    const measure = () => {
      const width = view.clientWidth;
      const height = view.clientHeight;
      const boardHeight = scene.offsetHeight;
      setSize((current) =>
        current.width === width && current.height === height && current.boardHeight === boardHeight
          ? current : { width, height, boardHeight },
      );
    };
    const observer = new ResizeObserver(measure);
    observer.observe(view);
    observer.observe(scene);
    measure();
    return () => observer.disconnect();
  }, [hasNodes]);

  useLayoutEffect(() => {
    if (!nextScroll.current) return;
    viewport.current?.scrollTo(nextScroll.current);
    nextScroll.current = null;
  }, [zoom]);

  function changeZoom(target: number, reset = false) {
    const view = viewport.current;
    if (!view) return;
    const nextZoom = Math.max(minZoom, Math.min(MAX_ZOOM, target));
    if (nextZoom === zoom) {
      if (reset) view.scrollTo(0, 0);
      return;
    }
    const x = (view.scrollLeft + size.width / 2 - centerX) / zoom;
    const y = (view.scrollTop + size.height / 2 - centerY) / zoom;
    const offsetX = Math.max(0, (size.width - boardWidth * nextZoom) / 2);
    const offsetY = Math.max(0, (size.height - size.boardHeight * nextZoom) / 2);
    nextScroll.current = reset ? { left: 0, top: 0 } : {
      left: x * nextZoom + offsetX - size.width / 2,
      top: y * nextZoom + offsetY - size.height / 2,
    };
    setZoom(nextZoom);
  }

  function fitBoard() {
    if (!size.boardHeight) return;
    changeZoom(fitZoom, true);
  }

  function startPan(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType === "touch" || event.button !== 0
      || !(event.target instanceof Element) || event.target.closest("button")) return;
    const view = event.currentTarget;
    view.setPointerCapture(event.pointerId);
    drag.current = {
      id: event.pointerId, x: event.clientX, y: event.clientY,
      left: view.scrollLeft, top: view.scrollTop,
    };
    setDragging(true);
  }

  function movePan(event: PointerEvent<HTMLDivElement>) {
    const start = drag.current;
    if (!start || start.id !== event.pointerId) return;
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

  function handleMapKeys(event: KeyboardEvent<HTMLDivElement>) {
    if (event.target !== event.currentTarget) return;
    switch (event.key) {
      case "+": case "=": changeZoom(zoom + .2); break;
      case "-": changeZoom(zoom - .2); break;
      case "0": fitBoard(); break;
      default: return;
    }
    event.preventDefault();
  }

  return (
    <section className="topology-map" aria-labelledby="topology-map-heading">
      <div className="topology-map-header">
        <h2 id="topology-map-heading">Peta layanan</h2>
        <div className="topology-map-controls" role="group" aria-label="Kontrol tampilan peta">
          <button type="button" aria-label="Perkecil peta" title="Perkecil peta" disabled={!hasNodes || zoom <= minZoom}
            onClick={() => changeZoom(zoom - .2)}><Minus size={16} aria-hidden="true" /></button>
          <output aria-label="Skala peta">{Math.round(zoom * 100)}%</output>
          <button type="button" aria-label="Perbesar peta" title="Perbesar peta" disabled={!hasNodes || zoom >= MAX_ZOOM}
            onClick={() => changeZoom(zoom + .2)}><Plus size={16} aria-hidden="true" /></button>
          <button type="button" disabled={!hasNodes} onClick={fitBoard} title="Muat seluruh peta">
            <Focus size={16} aria-hidden="true" /> <span>Muat semua</span>
          </button>
          <button type="button" aria-label="Reset tampilan peta" title="Reset tampilan peta" disabled={!hasNodes}
            onClick={() => changeZoom(1, true)}><RotateCcw size={15} aria-hidden="true" /></button>
        </div>
      </div>
      {hasNodes ? (
        <div ref={viewport} className="topology-viewport" data-dragging={dragging} role="region"
          aria-label="Kanvas peta layanan" aria-describedby="topology-map-help" tabIndex={0}
          onPointerDown={startPan} onPointerMove={movePan} onPointerUp={endPan}
          onPointerCancel={endPan} onLostPointerCapture={endPan} onKeyDown={handleMapKeys}>
          <div className="topology-world" style={{ width: worldWidth, height: worldHeight }}>
            <div className="topology-board" ref={board} style={{
              width: boardWidth, left: centerX, top: centerY, transform: `scale(${zoom})`,
              gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
            }}>
              {groups.map(({ service, incidents, totalIncidents }) => {
                const selectedService = selection?.kind === "service" && selection.id === service.id;
                const relatedService = selection?.kind === "incident" && incidents.some(({ id }) => id === selection.id);
                return (
                  <div className="topology-service-group" key={service.id} data-service-group={service.id}>
                    <button
                      type="button" className="topology-service-node" aria-pressed={selectedService}
                      data-related={relatedService} data-health={service.healthStatus} data-service-id={service.id}
                      onClick={() => onSelect({ kind: "service", id: service.id })}
                    >
                      <span className="topology-node-meta">
                        <span className="topology-health">{HEALTH_LABEL[service.healthStatus]}</span>
                        <span className={`topology-priority ${SEVERITY_BADGE_CLASS[service.criticality]}`}>{service.criticality}</span>
                      </span>
                      <strong>{service.name}</strong>
                      <span className="topology-node-count">
                        {totalIncidents === undefined ? "Relasi belum tersedia"
                          : totalIncidents === 0 ? "Tanpa insiden tercatat"
                            : incidents.length === totalIncidents ? `${totalIncidents} insiden terkait`
                              : `${incidents.length} dari ${totalIncidents} insiden terkait`}
                      </span>
                    </button>
                    {incidents.length > 0 && (
                      <ul className="topology-branches" aria-label={`Insiden terkait ${service.name}`}>
                        {incidents.map((incident) => {
                          const selectedIncident = selection?.kind === "incident" && selection.id === incident.id;
                          return (
                            <li key={incident.id} data-related={selectedService || selectedIncident}
                              data-incident-link={incident.id}>
                              <IncidentNode incident={incident} selected={selectedIncident} related={selectedService}
                                onSelect={() => onSelect({ kind: "incident", id: incident.id })} />
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      ) : <div className="topology-map-state">{fallback}</div>}
      <div className="topology-map-footer">
        <span className="topology-edge-key"><i aria-hidden="true" /> Insiden → layanan terdampak</span>
        {hasNodes && <span id="topology-map-help">Geser kanvas atau fokuskan dan gunakan tombol panah.</span>}
      </div>
    </section>
  );
}
