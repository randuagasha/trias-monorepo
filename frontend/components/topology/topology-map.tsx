"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type FocusEvent,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
} from "react";
import gsap from "gsap";
import { Crosshair, Focus, Minus, Plus, RotateCcw } from "lucide-react";
import { useReducedMotionPreference } from "@/lib/use-reduced-motion-preference";
import { HEALTH_LABEL, type ServiceGroup, type TopologySelection } from "./topology-data";
import {
  graphBounds,
  layoutTopology,
  relationshipPath,
  type GraphBounds,
  type Point,
} from "./topology-layout";
import { TopologyConnections, type TopologyEdge } from "./topology-connections";
import { IncidentNode, TopologyNode, type NodeEmphasis } from "./topology-node";

const DRAG_THRESHOLD = 6;
const MAX_ZOOM = 2.5;
const DEFAULT_VIEW = { width: 0, height: 0 };

interface Camera extends Point {
  zoom: number;
}

function framePadding(width: number, height: number) {
  return Math.min(54, width * 0.11, height * 0.11);
}

function centered(bounds: GraphBounds, width: number, height: number, maxZoom: number): Camera {
  const padding = framePadding(width, height);
  const zoom = Math.min(
    maxZoom,
    (width - padding * 2) / (bounds.right - bounds.left),
    (height - padding * 2) / (bounds.bottom - bounds.top),
  );
  return {
    x: width / 2 - ((bounds.left + bounds.right) / 2) * zoom,
    y: height / 2 - ((bounds.top + bounds.bottom) / 2) * zoom,
    zoom,
  };
}

function emphasis(selected: boolean, related: boolean, focused: boolean): NodeEmphasis {
  if (selected) return "selected";
  if (related) return "related";
  return focused ? "muted" : "normal";
}

export function TopologyMap({
  groups,
  layoutGroups,
  selection,
  category,
  onSelect,
  onClear,
  fallback,
}: {
  groups: ServiceGroup[];
  layoutGroups: ServiceGroup[];
  selection: TopologySelection | null;
  category: "service" | "incident" | null;
  onSelect: (node: TopologySelection) => void;
  onClear: () => void;
  fallback: ReactNode;
}) {
  const viewport = useRef<HTMLDivElement>(null);
  const board = useRef<HTMLDivElement>(null);
  const scale = useRef<HTMLOutputElement>(null);
  const camera = useRef<Camera>({ x: 0, y: 0, zoom: 1 });
  const destination = useRef<Camera | null>(null);
  const framingOverview = useRef(true);
  const tween = useRef<gsap.core.Tween | null>(null);
  const drag = useRef<{ pointer: number; origin: Point; camera: Camera; moved: boolean } | null>(
    null,
  );
  const ignoreClick = useRef(false);
  const previousSize = useRef(DEFAULT_VIEW);
  const previousLayout = useRef<ReturnType<typeof layoutTopology> | null>(null);
  const previousFocus = useRef<string | null>(null);
  const [view, setView] = useState(DEFAULT_VIEW);
  const [dragging, setDragging] = useState(false);
  const reduceMotion = useReducedMotionPreference();
  const [preview, setPreview] = useState<TopologySelection | null>(null);
  const narrow = view.width > 0 && view.width < 540;
  const clusters = useMemo(() => layoutTopology(layoutGroups, narrow), [layoutGroups, narrow]);
  const graph = useMemo(() => {
    const byService = new Map(groups.map((group) => [group.service.id, group]));
    return Array.from(clusters, ([id, cluster]) => ({ group: byService.get(id), cluster })).flatMap(
      ({ group, cluster }) => {
        if (!group) return [];
        return [
          {
            group,
            cluster,
            incidents: group.incidents.flatMap((incident) => {
              const node = cluster.incidents.get(incident.id);
              return node
                ? [
                    {
                      incident,
                      ...node,
                      path: relationshipPath(
                        node,
                        cluster.service,
                        cluster.radius,
                        node.point.x < cluster.service.x ? -1 : 1,
                      ),
                    },
                  ]
                : [];
            }),
          },
        ];
      },
    );
  }, [clusters, groups]);
  const nodes = useMemo(
    () =>
      graph.flatMap(({ group, cluster, incidents }) => [
        {
          id: group.service.id,
          kind: "service",
          serviceId: group.service.id,
          point: cluster.service,
          radius: cluster.radius,
          labelWidth: cluster.labelWidth,
        },
        ...incidents.map(({ incident, point, radius, labelWidth }) => ({
          id: incident.id,
          kind: "incident",
          serviceId: group.service.id,
          point,
          radius,
          labelWidth,
        })),
      ]),
    [graph],
  );
  const bounds = useMemo(() => graphBounds(nodes), [nodes]);
  const selected = nodes.find(({ id, kind }) => selection?.id === id && selection.kind === kind);
  const hovered = nodes.find(({ id, kind }) => preview?.id === id && preview.kind === kind);
  const hasFocus = Boolean(selected || hovered);
  const selectionKey = selected ? `${selected.kind}:${selected.id}` : null;
  const neighborhood = useMemo(
    () =>
      selected &&
      graphBounds(
        nodes.filter((node) =>
          selected.kind === "service"
            ? node.serviceId === selected.id
            : node.id === selected.id ||
              (node.kind === "service" && node.id === selected.serviceId),
        ),
      ),
    [nodes, selected],
  );

  const paint = useCallback(() => {
    const { x, y, zoom } = camera.current;
    if (board.current) {
      board.current.style.transform = `translate3d(${x}px, ${y}px, 0) scale(${zoom})`;
      // Keep labels readable when zoomed out, with a cap for dense clusters.
      const labelScale = Math.min(3.5, Math.max(1, 1 / zoom));
      board.current.style.setProperty("--label-scale", labelScale.toFixed(2));
      const overview = String(zoom < 0.62);
      if (board.current.dataset.overview !== overview) board.current.dataset.overview = overview;
    }
    const percentage = `${Math.round(zoom * 100)}%`;
    if (scale.current && scale.current.value !== percentage) scale.current.value = percentage;
  }, []);

  const move = useCallback(
    (next: Camera, animate = true) => {
      tween.current?.kill();
      tween.current = null;
      destination.current = next;
      if (animate && !reduceMotion) {
        tween.current = gsap.to(camera.current, {
          ...next,
          duration: 0.34,
          ease: "power3.out",
          onUpdate: paint,
          onComplete: () => {
            tween.current = null;
          },
        });
      } else {
        Object.assign(camera.current, next);
        paint();
      }
    },
    [paint, reduceMotion],
  );

  useEffect(
    () => () => {
      tween.current?.kill();
    },
    [],
  );
  useEffect(() => {
    if (reduceMotion) tween.current?.progress(1);
  }, [reduceMotion]);

  useLayoutEffect(() => {
    const surface = viewport.current;
    if (!surface) return;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setView((current) =>
        current.width === width && current.height === height ? current : { width, height },
      );
    });
    observer.observe(surface);
    return () => observer.disconnect();
  }, []);

  useLayoutEffect(() => {
    if (!bounds) {
      previousSize.current = DEFAULT_VIEW;
      return;
    }
    const width = view.width || viewport.current?.clientWidth || 0;
    const height = view.height || viewport.current?.clientHeight || 0;
    if (!width || !height) return;
    const previous = previousSize.current;
    if (!previous.width || previousLayout.current !== clusters || framingOverview.current) {
      framingOverview.current = true;
      move(centered(bounds, width, height, 1.1), false);
    } else if (previous.width !== width || previous.height !== height) {
      if (!tween.current && !drag.current?.moved) {
        const current = camera.current;
        move(
          {
            x: current.x + (width - previous.width) / 2,
            y: current.y + (height - previous.height) / 2,
            zoom: current.zoom,
          },
          false,
        );
      }
    } else {
      const { x, y, zoom } = camera.current;
      if (
        bounds.right * zoom + x < 0 ||
        bounds.left * zoom + x > width ||
        bounds.bottom * zoom + y < 0 ||
        bounds.top * zoom + y > height
      ) {
        framingOverview.current = true;
        move(centered(bounds, width, height, 1.1), false);
      }
    }
    previousLayout.current = clusters;
    previousSize.current = { width, height };
  }, [bounds, clusters, move, view]);

  function focusSelection() {
    if (neighborhood && view.width && view.height) {
      framingOverview.current = false;
      move(centered(neighborhood, view.width, view.height, 1.15));
    }
  }

  useEffect(() => {
    if (!view.width || !view.height || previousFocus.current === selectionKey) return;
    previousFocus.current = selectionKey;
    if (!neighborhood) return;

    const { x, y, zoom } = camera.current;
    const fit = centered(neighborhood, view.width, view.height, zoom);
    if (fit.zoom < zoom) {
      framingOverview.current = false;
      move(fit);
      return;
    }

    // Keep the current view unless the selection needs to be brought into frame.
    const padding = framePadding(view.width, view.height);
    const nextX = Math.min(
      view.width - padding - neighborhood.right * zoom,
      Math.max(padding - neighborhood.left * zoom, x),
    );
    const nextY = Math.min(
      view.height - padding - neighborhood.bottom * zoom,
      Math.max(padding - neighborhood.top * zoom, y),
    );
    if (nextX !== x || nextY !== y) {
      framingOverview.current = false;
      move({ x: nextX, y: nextY, zoom });
    }
  }, [move, neighborhood, selectionKey, view]);

  const zoomAt = useCallback(
    (factor: number, point: Point, smooth: boolean) => {
      if (!bounds || !view.width || !view.height) return;
      const { x, y, zoom } =
        (smooth && tween.current ? destination.current : null) ?? camera.current;
      const fit = centered(bounds, view.width, view.height, 1).zoom;
      const next = Math.max(Math.min(0.23, fit), Math.min(MAX_ZOOM, zoom * factor));
      if (next === zoom) return;
      framingOverview.current = false;
      const ratio = next / zoom;
      move(
        { x: point.x - (point.x - x) * ratio, y: point.y - (point.y - y) * ratio, zoom: next },
        smooth,
      );
    },
    [bounds, move, view],
  );

  useEffect(() => {
    const surface = viewport.current;
    if (!surface || !bounds) return;
    const wheel = (event: WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey && !surface.matches(":focus-within")) return;
      event.preventDefault();
      const { left, top } = surface.getBoundingClientRect();
      const delta =
        event.deltaY *
        (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? surface.clientHeight : 1);
      // Hardware wheel and trackpad deltas already arrive as a continuous sequence.
      zoomAt(
        Math.exp(-Math.max(-90, Math.min(90, delta)) * 0.0038),
        {
          x: event.clientX - left,
          y: event.clientY - top,
        },
        false,
      );
    };
    surface.addEventListener("wheel", wheel, { passive: false });
    return () => surface.removeEventListener("wheel", wheel);
  }, [bounds, zoomAt]);

  function fit(maxZoom = 1.1) {
    if (!bounds || !view.width || !view.height) return;
    framingOverview.current = true;
    move(centered(bounds, view.width, view.height, maxZoom));
  }

  function reset() {
    fit();
  }

  function startPan(event: PointerEvent<HTMLDivElement>) {
    if (!bounds || !event.isPrimary || event.button !== 0) return;
    ignoreClick.current = false;
    drag.current = {
      pointer: event.pointerId,
      origin: { x: event.clientX, y: event.clientY },
      camera: { ...camera.current },
      moved: false,
    };
    if (event.target instanceof Element && !event.target.closest("button")) {
      event.currentTarget.focus({ preventScroll: true });
    }
  }

  function pan(event: PointerEvent<HTMLDivElement>) {
    const start = drag.current;
    if (!start || start.pointer !== event.pointerId) return;
    const x = event.clientX - start.origin.x;
    const y = event.clientY - start.origin.y;
    if (!start.moved) {
      if (Math.hypot(x, y) < DRAG_THRESHOLD) return;
      start.moved = true;
      framingOverview.current = false;
      tween.current?.kill();
      tween.current = null;
      setPreview(null);
      start.camera = { ...camera.current };
      ignoreClick.current = true;
      event.currentTarget.setPointerCapture(event.pointerId);
      setDragging(true);
    }
    Object.assign(camera.current, { x: start.camera.x + x, y: start.camera.y + y });
    paint();
  }

  function endPan(event: PointerEvent<HTMLDivElement>) {
    if (drag.current?.pointer !== event.pointerId) return;
    drag.current = null;
    setDragging(false);
  }

  function handleClick(event: MouseEvent<HTMLDivElement>) {
    if (ignoreClick.current && event.detail > 0) {
      ignoreClick.current = false;
      event.stopPropagation();
      return;
    }
    if (event.target instanceof Element && !event.target.closest("button")) onClear();
  }

  function keepFocusedNodeVisible(event: FocusEvent<HTMLDivElement>) {
    const target = event.target;
    if (!(target instanceof HTMLButtonElement) || !target.matches(":focus-visible")) return;
    const surface = event.currentTarget.getBoundingClientRect();
    const rect = target.getBoundingClientRect();
    if (
      rect.left >= surface.left + 12 &&
      rect.right <= surface.right - 12 &&
      rect.top >= surface.top + 12 &&
      rect.bottom <= surface.bottom - 20
    )
      return;
    const node = nodes.find(
      ({ id, kind }) => id === target.dataset.nodeId && kind === target.dataset.kind,
    );
    if (!node) return;
    framingOverview.current = false;
    const { zoom } = camera.current;
    move({
      x: view.width / 2 - node.point.x * zoom,
      y: view.height / 2 - node.point.y * zoom,
      zoom,
    });
  }

  const middle = { x: view.width / 2, y: view.height / 2 };
  function handleKeys(event: KeyboardEvent<HTMLDivElement>) {
    if (event.target !== event.currentTarget || !bounds) return;
    const current = camera.current;
    const offsets: Record<string, Point> = {
      ArrowLeft: { x: 56, y: 0 },
      ArrowRight: { x: -56, y: 0 },
      ArrowUp: { x: 0, y: 56 },
      ArrowDown: { x: 0, y: -56 },
    };
    const offset = offsets[event.key];
    if (offset) {
      framingOverview.current = false;
      move({ ...current, x: current.x + offset.x, y: current.y + offset.y }, false);
    } else if (event.key === "+" || event.key === "=") zoomAt(1.25, middle, true);
    else if (event.key === "-") zoomAt(0.8, middle, true);
    else if (event.key === "0") fit();
    else return;
    event.preventDefault();
  }

  function explore(kind: TopologySelection["kind"], id: string, active: boolean) {
    if (drag.current?.moved) return;
    setPreview((current) => {
      if (current?.kind === kind && current.id === id) return active ? current : null;
      return active ? { kind, id } : current;
    });
  }

  const edges: TopologyEdge[] = graph.flatMap(({ group, incidents }) =>
    incidents.map(({ incident, path }) => {
      const related = [selected, hovered].some((node) =>
        node?.kind === "service" ? node.id === group.service.id : node?.id === incident.id,
      );
      const active = incident.status !== "RESOLVED" && incident.status !== "REJECTED";
      return {
        id: incident.id,
        path,
        emphasis: related ? "related" : hasFocus || category === "service" ? "muted" : "normal",
        tone:
          active && incident.severity === "P0"
            ? "critical"
            : active && incident.severity === "P1"
              ? "warning"
              : "neutral",
      };
    }),
  );

  return (
    <section className="topology-map" aria-labelledby="topology-map-heading">
      <header className="topology-map-header">
        <h2 id="topology-map-heading">Peta layanan</h2>
        <div className="topology-map-controls" role="group" aria-label="Kontrol tampilan peta">
          <button
            type="button"
            aria-label="Perkecil peta"
            title="Perkecil peta"
            disabled={!bounds}
            onClick={() => zoomAt(0.8, middle, true)}
          >
            <Minus size={16} aria-hidden="true" />
          </button>
          <output ref={scale} aria-label="Skala peta">
            100%
          </output>
          <button
            type="button"
            aria-label="Perbesar peta"
            title="Perbesar peta"
            disabled={!bounds}
            onClick={() => zoomAt(1.25, middle, true)}
          >
            <Plus size={16} aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label="Tampilkan seluruh peta"
            title="Tampilkan seluruh peta"
            disabled={!bounds}
            onClick={() => fit()}
          >
            <Focus size={16} aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label="Fokus pada pilihan"
            title="Fokus pada pilihan"
            disabled={!neighborhood}
            onClick={focusSelection}
          >
            <Crosshair size={16} aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label="Atur ulang peta"
            title="Atur ulang peta"
            disabled={!bounds}
            onClick={reset}
          >
            <RotateCcw size={15} aria-hidden="true" />
          </button>
        </div>
      </header>
      <div
        ref={viewport}
        className="topology-viewport"
        data-dragging={dragging}
        data-has-nodes={Boolean(bounds)}
        role="region"
        aria-label="Kanvas peta layanan"
        aria-describedby="topology-map-help"
        tabIndex={bounds ? 0 : undefined}
        onPointerDown={startPan}
        onPointerMove={pan}
        onPointerUp={endPan}
        onPointerLeave={(event) => {
          if (!drag.current?.moved) endPan(event);
        }}
        onPointerCancel={endPan}
        onLostPointerCapture={endPan}
        onClickCapture={handleClick}
        onFocus={keepFocusedNodeVisible}
        onKeyDown={handleKeys}
      >
        {!bounds ? (
          <div className="topology-map-state">{fallback}</div>
        ) : (
          <div ref={board} className="topology-board" data-narrow={narrow} data-dense={nodes.length > 24}>
            <TopologyConnections edges={edges} reduceMotion={reduceMotion} />
            {graph.map(({ group: { service, totalIncidents }, cluster, incidents }, index) => {
              const serviceSelected = selected?.kind === "service" && selected.id === service.id;
              const relatedService =
                (hovered?.id === service.id && hovered.kind === "service") ||
                [selected, hovered].some(
                  (node) => node?.kind === "incident" && node.serviceId === service.id,
                );
              const count =
                totalIncidents === undefined
                  ? "Hubungan belum tersedia"
                  : `${totalIncidents} insiden`;
              return (
                <div
                  key={service.id}
                  className="topology-node-group"
                  aria-label={service.name}
                  role="group"
                  style={{ "--node-enter-delay": `${Math.min(index, 5) * 28}ms` } as CSSProperties}
                >
                  <TopologyNode
                    kind="service"
                    id={service.id}
                    label={service.name}
                    title={service.name}
                    detail={`${HEALTH_LABEL[service.healthStatus]} · ${service.criticality} · ${count}`}
                    tone={service.healthStatus}
                    primary={cluster.primary}
                    affected={incidents.some(
                      ({ incident }) =>
                        incident.status !== "RESOLVED" && incident.status !== "REJECTED",
                    )}
                    emphasis={emphasis(
                      serviceSelected,
                      relatedService,
                      hasFocus || (category === "incident" && incidents.length === 0),
                    )}
                    position={cluster.service}
                    radius={cluster.radius}
                    labelWidth={cluster.labelWidth}
                    onSelect={() => onSelect({ kind: "service", id: service.id })}
                    onExplore={(active) => explore("service", service.id, active)}
                  />
                  {incidents.map(({ incident, point, radius, labelWidth }) => (
                    <IncidentNode
                      key={incident.id}
                      incident={incident}
                      position={point}
                      radius={radius}
                      labelWidth={labelWidth}
                      emphasis={emphasis(
                        selected?.kind === "incident" && selected.id === incident.id,
                        serviceSelected ||
                          (hovered?.kind === "service" && hovered.id === service.id) ||
                          hovered?.id === incident.id,
                        hasFocus || category === "service",
                      )}
                      onSelect={() => onSelect({ kind: "incident", id: incident.id })}
                      onExplore={(active) => explore("incident", incident.id, active)}
                    />
                  ))}
                </div>
              );
            })}
          </div>
        )}
      </div>
      <footer className="topology-map-footer">
        <span className="topology-edge-key">
          <i aria-hidden="true" /> Insiden → layanan terdampak
        </span>
        <span className="topology-incident-key">
          <span data-level="P0">
            <i aria-hidden="true" /> P0 aktif
          </span>
          <span data-level="P1">
            <i aria-hidden="true" /> P1 aktif
          </span>
        </span>
        <span id="topology-map-help">
          Geser peta untuk menjelajah. Klik peta lalu gulir untuk memperbesar atau memperkecil.
        </span>
      </footer>
    </section>
  );
}
