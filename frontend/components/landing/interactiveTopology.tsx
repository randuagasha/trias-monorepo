"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Activity, ArrowRight, RotateCcw, ServerCog } from "lucide-react";

type ServiceId = "client" | "edge" | "checkout" | "payments" | "database" | "redis" | "auth";
type Health = "HEALTHY" | "DEGRADED" | "CRITICAL";

type Service = {
  id: ServiceId;
  name: string;
  category: string;
  x: number;
  y: number;
  latency: string;
  errorRate: string;
  requests: string;
  description: string;
};

const services: Service[] = [
  {
    id: "client",
    name: "CLIENT APPLICATION",
    category: "CLIENT",
    x: 90,
    y: 270,
    latency: "125 ms",
    errorRate: "0.03%",
    requests: "1.8k / min",
    description:
      "Requests from the storefront reach the checkout route through the edge gateway.",
  },
  {
    id: "edge",
    name: "EDGE GATEWAY",
    category: "INGRESS",
    x: 300,
    y: 270,
    latency: "24 ms",
    errorRate: "0.02%",
    requests: "2.4k / min",
    description: "Routes customer traffic to checkout and forwards request context.",
  },
  {
    id: "checkout",
    name: "CHECKOUT API",
    category: "APPLICATION",
    x: 520,
    y: 270,
    latency: "82 ms",
    errorRate: "0.02%",
    requests: "1.8k / min",
    description:
      "Coordinates checkout requests and depends on payments, cache, and identity services.",
  },
  {
    id: "payments",
    name: "PAYMENTS WORKER",
    category: "WORKER",
    x: 760,
    y: 160,
    latency: "42 ms",
    errorRate: "0.01%",
    requests: "740 / min",
    description:
      "Processes payment jobs and waits for a database connection before each write.",
  },
  {
    id: "database",
    name: "DB PRIMARY",
    category: "DATABASE",
    x: 760,
    y: 370,
    latency: "18 ms",
    errorRate: "0.02%",
    requests: "1.2k / min",
    description:
      "Primary transaction store. The incident simulation saturates its 12-connection pool.",
  },
  {
    id: "redis",
    name: "REDIS CACHE",
    category: "CACHE",
    x: 520,
    y: 490,
    latency: "3 ms",
    errorRate: "0.01%",
    requests: "5.6k / min",
    description: "Serves short-lived checkout and catalog data from memory.",
  },
  {
    id: "auth",
    name: "AUTH SERVICE",
    category: "IDENTITY",
    x: 300,
    y: 490,
    latency: "32 ms",
    errorRate: "0.03%",
    requests: "1.1k / min",
    description: "Validates customer sessions before checkout changes are accepted.",
  },
];

const dependencies: Array<{ from: ServiceId; to: ServiceId; path: string }> = [
  { from: "client", to: "edge", path: "M178 270 H210" },
  { from: "edge", to: "checkout", path: "M388 270 H430" },
  { from: "checkout", to: "payments", path: "M608 258 H642 V160 H670" },
  { from: "payments", to: "database", path: "M760 204 V326" },
  { from: "checkout", to: "redis", path: "M520 314 V446" },
  { from: "checkout", to: "auth", path: "M432 292 H402 V490 H388" },
];

function collectRelated(start: ServiceId, direction: "upstream" | "downstream") {
  const visited = new Set<ServiceId>([start]);
  const queue = [start];

  while (queue.length > 0) {
    const current = queue.shift();
    if (!current) continue;
    for (const edge of dependencies) {
      const next =
        direction === "upstream" && edge.to === current
          ? edge.from
          : direction === "downstream" && edge.from === current
            ? edge.to
            : undefined;
      if (next && !visited.has(next)) {
        visited.add(next);
        queue.push(next);
      }
    }
  }

  visited.delete(start);
  return visited;
}

function getHealth(id: ServiceId, stage: number): Health {
  if (id === "database" && stage >= 1) return "CRITICAL";
  if (id === "payments" && stage >= 2) return "DEGRADED";
  if (id === "checkout" && stage >= 3) return "DEGRADED";
  if (id === "client" && stage >= 4) return "DEGRADED";
  return "HEALTHY";
}

function getLatency(id: ServiceId, stage: number) {
  if (id === "database" && stage >= 1) return "1,240 ms";
  if (id === "payments" && stage >= 2) return "480 ms";
  if (id === "checkout" && stage >= 3) return "910 ms";
  if (id === "client" && stage >= 4) return "1,240 ms";
  return services.find((service) => service.id === id)?.latency ?? "—";
}

export function InteractiveTopology() {
  const graphRef = useRef<SVGSVGElement>(null);
  const [selectedId, setSelectedId] = useState<ServiceId>("database");
  const [hoveredId, setHoveredId] = useState<ServiceId | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [simulationStage, setSimulationStage] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const highlightId = hoveredId ?? selectedId;
  const selected = services.find((service) => service.id === selectedId) ?? services[4];
  const upstream = useMemo(() => collectRelated(highlightId, "upstream"), [highlightId]);
  const downstream = useMemo(() => collectRelated(highlightId, "downstream"), [highlightId]);
  const inspectorUpstream = useMemo(() => collectRelated(selectedId, "upstream"), [selectedId]);
  const inspectorDownstream = useMemo(
    () => collectRelated(selectedId, "downstream"),
    [selectedId],
  );
  const related = useMemo(
    () => new Set([highlightId, ...upstream, ...downstream]),
    [highlightId, upstream, downstream],
  );

  useEffect(() => {
    const graph = graphRef.current;
    if (!isPlaying || !graph) return;
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (preference.matches) return;

    const animations: Animation[] = [];
    const route: ServiceId[] = ["client", "edge", "checkout", "payments", "database"];
    let delay = 0;

    for (const [index, id] of route.entries()) {
      if (index > 0) {
        const path = graph.querySelector<SVGPathElement>(
          `[data-edge="${route[index - 1]}-${id}"]`,
        );
        if (path) {
          const length = path.getTotalLength();
          const duration = 540;
          animations.push(
            path.animate(
              [
                { strokeDasharray: `${length}`, strokeDashoffset: `${length}` },
                { strokeDasharray: `${length}`, strokeDashoffset: "0" },
              ],
              { duration, delay, fill: "backwards", easing: "ease-in-out" },
            ),
          );
          delay += duration;
        }
      }

      const face = graph.querySelector<SVGRectElement>(
        `[data-node="${id}"] .topology-node-face`,
      );
      if (face) {
        const duration = 280;
        animations.push(
          face.animate([{ opacity: 0.55 }, { opacity: 1 }], {
            duration,
            delay,
            fill: "backwards",
            easing: "ease-out",
          }),
        );
        delay += duration;
      }
    }

    const cancel = () => animations.forEach((animation) => animation.cancel());
    preference.addEventListener("change", cancel);
    return () => {
      preference.removeEventListener("change", cancel);
      cancel();
    };
  }, [isPlaying]);

  useEffect(() => {
    if (!isPlaying || simulationStage >= 4) return;
    const timer = window.setTimeout(() => {
      setSimulationStage((stage) => stage + 1);
      if (simulationStage === 3) setIsPlaying(false);
    }, 1140);
    return () => window.clearTimeout(timer);
  }, [isPlaying, simulationStage]);

  const resetView = () => {
    setSelectedId("database");
    setHoveredId(null);
    setShowAll(true);
  };

  const startSimulation = () => {
    if (simulationStage >= 4) setSimulationStage(0);
    setIsPlaying(true);
  };

  const upstreamNames = services
    .filter((service) => inspectorUpstream.has(service.id))
    .map((service) => service.name);
  const downstreamNames = services
    .filter((service) => inspectorDownstream.has(service.id))
    .map((service) => service.name);
  const inspectorHealth = getHealth(selected.id, simulationStage);
  const inspectorErrorRate =
    selected.id === "database" && simulationStage >= 1
      ? "8.4%"
      : selected.id === "payments" && simulationStage >= 2
        ? "2.1%"
        : selected.id === "checkout" && simulationStage >= 3
          ? "11.8%"
          : selected.id === "client" && simulationStage >= 4
            ? "11.8%"
            : selected.errorRate;

  return (
    <section className="topology-section" id="system" aria-labelledby="topology-title">
      <div className="topology-intro" data-scroll-reveal="rise">
        <div>
          <p className="eyebrow">SYSTEM ARCHITECTURE / DEPENDENCY MAP</p>
          <h2 id="topology-title">
            THE SYSTEM
            <br />
            <span>UNDER PRESSURE.</span>
          </h2>
        </div>
        <p>
          Follow service dependencies to see where a failure starts and how it reaches the
          customer. Select a node to inspect its path.
        </p>
      </div>

      <div className="topology-toolbar">
        <span>
          <ServerCog size={15} /> INCIDENT TOPOLOGY <i>·</i> CHECKOUT / P1
        </span>
        <div className="topology-actions">
          <button
            type="button"
            onClick={() => setShowAll((value) => !value)}
            aria-pressed={showAll}
          >
            {showAll ? "HIDE UNRELATED" : "SHOW ALL DEPENDENCIES"}
          </button>
          <button type="button" onClick={resetView}>
            <RotateCcw size={13} /> RESET VIEW
          </button>
        </div>
      </div>

      <div className="topology-workbench">
        <div className="topology-graph-wrap">
          <svg
            ref={graphRef}
            className="topology-graph"
            viewBox="0 0 900 570"
            role="group"
            aria-label="Interactive service dependency graph"
          >
            <defs>
              <marker
                id="topology-arrow"
                markerWidth="8"
                markerHeight="8"
                refX="6"
                refY="3"
                orient="auto"
                markerUnits="strokeWidth"
              >
                <path d="M0 0 L6 3 L0 6 Z" fill="#343a36" />
              </marker>
              <filter id="topology-shadow" x="-20%" y="-20%" width="150%" height="160%">
                <feOffset dx="5" dy="5" />
                <feComponentTransfer>
                  <feFuncA type="table" tableValues="0 0.2" />
                </feComponentTransfer>
                <feMerge>
                  <feMergeNode />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>
            {dependencies.map((edge) => {
              const active = related.has(edge.from) && related.has(edge.to);
              return (
                <path
                  key={`${edge.from}-${edge.to}`}
                  data-edge={`${edge.from}-${edge.to}`}
                  className={`topology-edge${active ? " is-active" : ""}${!showAll && !active ? " is-dimmed" : ""}`}
                  d={edge.path}
                  markerEnd="url(#topology-arrow)"
                />
              );
            })}
            {services.map((service) => {
              const health = getHealth(service.id, simulationStage);
              const selectedNode = selectedId === service.id;
              const rootCause = service.id === "database" && simulationStage >= 1;
              return (
                <g
                  key={service.id}
                  data-node={service.id}
                  className={`topology-node health-${health.toLowerCase()}${selectedNode ? " is-selected" : ""}${rootCause ? " is-root-cause" : ""}${!showAll && !related.has(service.id) ? " is-dimmed" : ""}`}
                  transform={`translate(${service.x - 89} ${service.y - 43})`}
                  role="button"
                  tabIndex={0}
                  aria-pressed={selectedNode}
                  aria-label={`${service.name}, ${health.toLowerCase()}, ${getLatency(service.id, simulationStage)} latency`}
                  onClick={() => setSelectedId(service.id)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      setSelectedId(service.id);
                    }
                  }}
                  onMouseEnter={() => setHoveredId(service.id)}
                  onMouseLeave={() => setHoveredId(null)}
                  onFocus={() => setHoveredId(service.id)}
                  onBlur={() => setHoveredId(null)}
                >
                  <rect className="topology-node-face" width="178" height="86" rx="2" />
                  <text className="topology-node-category" x="12" y="18">
                    {service.category}
                  </text>
                  <text className="topology-node-health" x="166" y="18" textAnchor="end">
                    {health}
                  </text>
                  <text className="topology-node-name" x="12" y="43">
                    {service.name}
                  </text>
                  <path className="topology-node-rule" d="M12 53 H166" />
                  <text className="topology-node-metric-label" x="12" y="72">
                    LATENCY
                  </text>
                  <text className="topology-node-metric" x="166" y="72" textAnchor="end">
                    {getLatency(service.id, simulationStage)}
                  </text>
                  {rootCause && (
                    <text className="topology-root-label" x="89" y="-7" textAnchor="middle">
                      ROOT CAUSE
                    </text>
                  )}
                </g>
              );
            })}
          </svg>

          <div className="topology-mobile-list" aria-label="Service dependency sequence">
            {services.map((service) => {
              const health = getHealth(service.id, simulationStage);
              const parents = dependencies
                .filter((edge) => edge.to === service.id)
                .map((edge) => services.find((candidate) => candidate.id === edge.from)?.name);
              const children = dependencies
                .filter((edge) => edge.from === service.id)
                .map((edge) => services.find((candidate) => candidate.id === edge.to)?.name);
              return (
                <div className="topology-mobile-item" key={service.id}>
                  <button
                    type="button"
                    className={`topology-mobile-node health-${health.toLowerCase()}${selectedId === service.id ? " is-selected" : ""}`}
                    onClick={() => setSelectedId(service.id)}
                    aria-pressed={selectedId === service.id}
                  >
                    <span>
                      {service.category} / {health}
                      {service.id === "database" && simulationStage > 0 ? " / ROOT CAUSE" : ""}
                    </span>
                    <strong>{service.name}</strong>
                    <small>{getLatency(service.id, simulationStage)} LATENCY</small>
                  </button>
                  <span className="topology-mobile-links">
                    {parents.length ? `UPSTREAM: ${parents.join(" · ")}` : "ENTRY POINT"}
                    {children.length
                      ? ` / DOWNSTREAM: ${children.join(" · ")}`
                      : " / SERVICE LEAF"}
                  </span>
                </div>
              );
            })}
          </div>

          <div className="topology-legend" aria-label="Health state legend">
            <span>
              <i className="legend-healthy" /> HEALTHY
            </span>
            <span>
              <i className="legend-degraded" /> DEGRADED
            </span>
            <span>
              <i className="legend-critical" /> CRITICAL
            </span>
            <span>
              <b /> SELECTED
            </span>
          </div>
        </div>

        <aside className="topology-inspector" aria-live="polite">
          <div className="inspector-heading">
            <span>SERVICE INSPECTOR</span>
            <span>
              {"NODE / "}
              {String(services.findIndex((service) => service.id === selected.id) + 1).padStart(
                2,
                "0",
              )}
            </span>
          </div>
          <div className="inspector-service">
            <span>{selected.category}</span>
            <h3>{selected.name}</h3>
            <strong className={`health-label health-${inspectorHealth.toLowerCase()}`}>
              {inspectorHealth}
            </strong>
          </div>
          <dl className="inspector-metrics">
            <div>
              <dt>LATENCY</dt>
              <dd>{getLatency(selected.id, simulationStage)}</dd>
            </div>
            <div>
              <dt>ERROR RATE</dt>
              <dd>{inspectorErrorRate}</dd>
            </div>
            <div>
              <dt>REQUEST VOLUME</dt>
              <dd>{selected.requests}</dd>
            </div>
          </dl>
          <p className="inspector-description">{selected.description}</p>
          <div className="inspector-dependencies">
            <div>
              <span>UPSTREAM</span>
              <p>{upstreamNames.length ? upstreamNames.join(" · ") : "NO UPSTREAM SERVICE"}</p>
            </div>
            <div>
              <span>DOWNSTREAM</span>
              <p>
                {downstreamNames.length ? downstreamNames.join(" · ") : "NO DOWNSTREAM SERVICE"}
              </p>
            </div>
          </div>
          <div className="simulation-panel">
            <div>
              <Activity size={14} />
              <span>INCIDENT SIMULATION</span>
              <b>{String(simulationStage).padStart(2, "0")} / 04</b>
            </div>
            <p>
              {simulationStage === 0
                ? "DB PRIMARY is healthy. Start the local sequence to trace a pool failure."
                : simulationStage === 1
                  ? "DB PRIMARY pool reaches capacity."
                  : simulationStage === 2
                    ? "PAYMENTS WORKER starts timing out."
                    : simulationStage === 3
                      ? "CHECKOUT API errors begin to rise."
                      : "CLIENT APPLICATION requests are affected."}
            </p>
            <div className="simulation-actions">
              <button
                type="button"
                className="simulation-run"
                onClick={startSimulation}
                disabled={isPlaying}
              >
                <span>
                  {simulationStage >= 4
                    ? "REPLAY SIMULATION"
                    : simulationStage > 0
                      ? "RESUME PROPAGATION"
                      : "RUN INCIDENT SIMULATION"}
                </span>
                <ArrowRight size={13} aria-hidden="true" />
              </button>
              <button
                type="button"
                className="simulation-pause"
                onClick={() => setIsPlaying(false)}
                disabled={!isPlaying}
              >
                PAUSE
              </button>
            </div>
          </div>
          <div className="inspector-foot">
            <span>LOCAL DEMO DATA</span>
            <span>NO EXTERNAL ACTIONS</span>
          </div>
        </aside>
      </div>
      <div className="topology-caption">
        <span>REQUEST FLOW</span>
        <i data-scroll-reveal="line" />
        <span>DEPENDENCY DIRECTION</span>
        <span className="mono">7 SERVICES / 6 EDGES / SIMULATED INCIDENT</span>
      </div>
    </section>
  );
}
