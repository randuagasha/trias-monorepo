"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { AnimatePresence, motion } from "motion/react";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { Activity, AlertTriangle, Boxes, Database, Globe2, Pause, Play, RotateCcw, Server, ShieldCheck } from "lucide-react";
import type { LucideIcon } from "lucide-react";

gsap.registerPlugin(ScrollTrigger);

type ServiceId = "database" | "redis" | "auth" | "payments" | "checkout" | "edge" | "client";
type ServiceStatus = "HEALTHY" | "DEGRADED" | "CRITICAL";
type Position = { x: number; y: number };
type Service = {
  id: ServiceId;
  name: string;
  category: string;
  icon: LucideIcon;
  position: Position;
  dependencies: ServiceId[];
  latency: string;
  errors: string;
  requests: string;
  description: string;
};
type Dependency = { from: ServiceId; to: ServiceId; path: string; impactAt?: number };

const services: Service[] = [
  { id: "database", name: "DB PRIMARY", category: "PERSISTENCE / POSTGRESQL", icon: Database, position: { x: 9, y: 48 }, dependencies: [], latency: "9 ms", errors: "0.02%", requests: "1.2K / MIN", description: "Primary connection pool for checkout transactions. Capacity is 12 concurrent connections." },
  { id: "redis", name: "REDIS CACHE", category: "CACHE / SESSION STORE", icon: Boxes, position: { x: 30, y: 82 }, dependencies: [], latency: "3 ms", errors: "0.01%", requests: "1.9K / MIN", description: "Session and cart cache serving checkout and authentication reads." },
  { id: "auth", name: "AUTH SERVICE", category: "IDENTITY / TOKEN EXCHANGE", icon: ShieldCheck, position: { x: 52, y: 14 }, dependencies: [], latency: "16 ms", errors: "0.02%", requests: "820 / MIN", description: "Validates customer sessions before checkout requests reach the payment path." },
  { id: "payments", name: "PAYMENTS WORKER", category: "ASYNC / JOB PROCESSOR", icon: Boxes, position: { x: 30, y: 48 }, dependencies: ["database", "redis"], latency: "31 ms", errors: "0.03%", requests: "1.7K / MIN", description: "Consumes payment jobs and persists transaction results in the primary database." },
  { id: "checkout", name: "CHECKOUT API", category: "APPLICATION / REST", icon: Server, position: { x: 52, y: 48 }, dependencies: ["payments", "auth"], latency: "42 ms", errors: "0.08%", requests: "2.4K / MIN", description: "Coordinates checkout requests, identity validation, and payment processing." },
  { id: "edge", name: "EDGE GATEWAY", category: "INGRESS / ROUTING", icon: Globe2, position: { x: 72, y: 48 }, dependencies: ["checkout"], latency: "18 ms", errors: "0.01%", requests: "2.7K / MIN", description: "Routes public traffic to the checkout API and records request outcomes." },
  { id: "client", name: "CLIENT APPLICATION", category: "WEB / CUSTOMER TRAFFIC", icon: Activity, position: { x: 90, y: 48 }, dependencies: ["edge"], latency: "22 ms", errors: "0.01%", requests: "2.7K / MIN", description: "Customer-facing application receiving checkout responses from the edge." },
];

const dependencies: Dependency[] = [
  { from: "database", to: "payments", path: "M 185 288 C 194 288 204 288 215 288", impactAt: 0 },
  { from: "redis", to: "payments", path: "M 300 428 C 340 405 340 365 300 352" },
  { from: "auth", to: "checkout", path: "M 520 84 C 520 126 520 178 520 225" },
  { from: "payments", to: "checkout", path: "M 385 288 C 400 288 420 288 435 288", impactAt: 1 },
  { from: "checkout", to: "edge", path: "M 605 288 C 615 288 625 288 635 288", impactAt: 2 },
  { from: "edge", to: "client", path: "M 805 288 C 808 288 812 288 815 288", impactAt: 3 },
];

const propagation: { service: ServiceId; label: string }[] = [
  { service: "database", label: "POOL SATURATED" },
  { service: "payments", label: "JOB RETRIES RISE" },
  { service: "checkout", label: "HTTP 500 ERRORS" },
  { service: "edge", label: "REQUESTS DEGRADED" },
  { service: "client", label: "42 REQUESTS FAILED" },
];

function getStatus(id: ServiceId, stage: number): ServiceStatus {
  if (id === "database" && stage >= 0) return "CRITICAL";
  if (id === "payments" && stage >= 1) return "DEGRADED";
  if (id === "checkout" && stage >= 2) return "CRITICAL";
  if (id === "edge" && stage >= 3) return "DEGRADED";
  if (id === "client" && stage >= 4) return "CRITICAL";
  return "HEALTHY";
}

function getMetric(service: Service, stage: number) {
  if (service.id === "database" && stage >= 0) return "P95 4.8 S · POOL 12/12";
  if (service.id === "payments" && stage >= 1) return "P95 618 MS · RETRIES 14%";
  if (service.id === "checkout" && stage >= 2) return "ERR 18.6% · P95 842 MS";
  if (service.id === "edge" && stage >= 3) return "ERR 14.3% · P95 522 MS";
  if (service.id === "client" && stage >= 4) return "42 FAILED · 2.7K REQS";
  return `P95 ${service.latency} · ERR ${service.errors}`;
}

function getDownstream(serviceId: ServiceId) {
  return services.filter((service) => service.dependencies.includes(serviceId));
}

type TopologyNodeProps = {
  service: Service;
  status: ServiceStatus;
  metric: string;
  selected: boolean;
  related: boolean;
  dimmed: boolean;
  rootCause: boolean;
  impactLabel?: string;
  onSelect: (id: ServiceId) => void;
  onHover: (id: ServiceId | null) => void;
};

function TopologyNode({ service, status, metric, selected, related, dimmed, rootCause, impactLabel, onSelect, onHover }: TopologyNodeProps) {
  const Icon = service.icon;
  const positionStyle = { left: `${service.position.x}%`, top: `${service.position.y}%` } as CSSProperties;
  const classes = ["topology-node", `is-${status.toLowerCase()}`, selected && "is-selected", related && "is-related", dimmed && "is-dimmed", rootCause && "is-root-cause"].filter(Boolean).join(" ");

  return (
    <button
      className={classes}
      type="button"
      style={positionStyle}
      aria-pressed={selected}
      aria-label={`${service.name}, ${service.category}, ${status}, ${metric}`}
      onClick={() => onSelect(service.id)}
      onPointerEnter={() => onHover(service.id)}
      onPointerLeave={() => onHover(null)}
      onFocus={() => onHover(service.id)}
      onBlur={() => onHover(null)}
    >
      <span className="topology-node-top"><Icon size={15} strokeWidth={2.2} /><span>{service.category}</span></span>
      <strong>{service.name}</strong>
      <span className="topology-node-state"><i />{status}{impactLabel && <b>{impactLabel}</b>}</span>
      <span className="topology-node-metric">{metric}</span>
      <span className="topology-node-mobile-link">UPSTREAM / {service.dependencies.length ? service.dependencies.map((id) => services.find((item) => item.id === id)?.name).join(" · ") : "SOURCE SERVICE"}</span>
    </button>
  );
}

type InspectorProps = { service: Service | null; stage: number };

function TopologyInspector({ service, stage }: InspectorProps) {
  const selectedStatus = service ? getStatus(service.id, stage) : null;
  const upstream = service?.dependencies.map((id) => services.find((item) => item.id === id)).filter((item): item is Service => Boolean(item)) ?? [];
  const downstream = service ? getDownstream(service.id) : [];
  const detail = service ? (
    <>
      <div className="inspector-service-heading">
        <div><span className="inspector-eyebrow">SELECTED SERVICE / {service.id.toUpperCase()}</span><h3>{service.name}</h3></div>
        <span className={`inspector-status is-${selectedStatus?.toLowerCase()}`}><i />{selectedStatus}</span>
      </div>
      <p className="inspector-description">{service.description}</p>
      <div className="inspector-metrics" aria-label="Service metrics">
        <div><span>P95 LATENCY</span><strong>{service.id === "database" && stage >= 0 ? "4.8 s" : service.id === "payments" && stage >= 1 ? "618 ms" : service.id === "checkout" && stage >= 2 ? "842 ms" : service.id === "edge" && stage >= 3 ? "522 ms" : service.latency}</strong></div>
        <div><span>ERROR RATE</span><strong>{service.id === "database" && stage >= 0 ? "96.2%" : service.id === "payments" && stage >= 1 ? "2.1%" : service.id === "checkout" && stage >= 2 ? "18.6%" : service.id === "edge" && stage >= 3 ? "14.3%" : service.id === "client" && stage >= 4 ? "42 FAILED" : service.errors}</strong></div>
        <div><span>REQUEST VOLUME</span><strong>{service.id === "client" && stage >= 4 ? "2.7K / MIN" : service.requests}</strong></div>
      </div>
      <div className="inspector-relations">
        <div><span>UPSTREAM DEPENDENCIES</span><div>{upstream.length ? upstream.map((item) => <b key={item.id}>{item.name}</b>) : <b>SOURCE SERVICE</b>}</div></div>
        <div><span>DOWNSTREAM DEPENDENTS</span><div>{downstream.length ? downstream.map((item) => <b key={item.id}>{item.name}</b>) : <b>NO DIRECT DEPENDENTS</b>}</div></div>
      </div>
      {service.id === "database" && <div className={`inspector-diagnosis${stage >= 0 ? " is-live" : ""}`}><span><AlertTriangle size={14} /> SCENARIO ROOT CAUSE</span><strong>{stage >= 0 ? "Connection pool saturated at 12 / 12." : "Run the incident simulation to trace pool saturation through dependent services."}</strong></div>}
    </>
  ) : (
    <div className="inspector-overview">
      <span className="inspector-eyebrow">SYSTEM OVERVIEW / LIVE LOCAL SCENARIO</span>
      <h3>Seven services.<br />One dependency chain.</h3>
      <p>Select a service to inspect its health, upstream dependencies, and downstream impact. Hover or focus a node to isolate its direct connections.</p>
      <div className="overview-stat"><strong>{services.length.toString().padStart(2, "0")}</strong><span>SERVICES MAPPED</span></div>
      <div className="overview-stat"><strong>{dependencies.length.toString().padStart(2, "0")}</strong><span>DIRECTIONAL DEPENDENCIES</span></div>
    </div>
  );

  return <AnimatePresence mode="wait" initial={false}><motion.div key={service?.id ?? "overview"} className="topology-inspector-content" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -5 }} transition={{ duration: .18, ease: "easeOut" }}>{detail}</motion.div></AnimatePresence>;
}

type ControlsProps = {
  stage: number;
  running: boolean;
  paused: boolean;
  onReset: () => void;
  onShowAll: () => void;
  onSimulate: () => void;
  onPause: () => void;
};

function TopologyControls({ stage, running, paused, onReset, onShowAll, onSimulate, onPause }: ControlsProps) {
  const runLabel = running ? (paused ? "PROPAGATION PAUSED" : "INCIDENT PROPAGATING") : stage >= 0 ? "PROPAGATION COMPLETE" : "SCENARIO READY";
  return (
    <div className="topology-controls">
      <div className="topology-run-state"><i className={running && !paused ? "is-running" : ""} /><span>{runLabel}</span></div>
      <div className="topology-control-buttons">
        <button type="button" className="topology-control-secondary" onClick={onReset}><RotateCcw size={13} /> RESET VIEW</button>
        <button type="button" className="topology-control-secondary" onClick={onShowAll}>SHOW ALL DEPENDENCIES</button>
        <button type="button" className="topology-control-primary" onClick={onSimulate}><Play size={13} fill="currentColor" /> SIMULATE INCIDENT</button>
        <button type="button" className="topology-control-secondary" onClick={onPause} disabled={!running}><>{paused ? <Play size={13} fill="currentColor" /> : <Pause size={13} />}</> {paused ? "RESUME" : "PAUSE"}</button>
      </div>
    </div>
  );
}

export function ProblemSection() {
  const sectionRef = useRef<HTMLElement>(null);
  const [selectedId, setSelectedId] = useState<ServiceId | null>("database");
  const [hoveredId, setHoveredId] = useState<ServiceId | null>(null);
  const [incidentStage, setIncidentStage] = useState(-1);
  const [isPaused, setIsPaused] = useState(false);
  const isRunning = incidentStage >= 0 && incidentStage < propagation.length - 1;
  const selectedService = services.find((service) => service.id === selectedId) ?? null;
  const focusId = hoveredId ?? selectedId;
  const focusService = services.find((service) => service.id === focusId);
  const relatedIds = new Set(focusService ? [focusService.id, ...focusService.dependencies, ...getDownstream(focusService.id).map((service) => service.id)] : services.map((service) => service.id));
  const impactedCount = services.filter((service) => getStatus(service.id, incidentStage) !== "HEALTHY").length;

  useEffect(() => {
    if (!isRunning || isPaused) return;
    const timer = window.setTimeout(() => setIncidentStage((stage) => Math.min(stage + 1, propagation.length - 1)), 1050);
    return () => window.clearTimeout(timer);
  }, [incidentStage, isPaused, isRunning]);

  useGSAP(() => {
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduceMotion) return;
    gsap.to(".topology-edge", {
      strokeDashoffset: 0,
      stagger: .13,
      ease: "none",
      scrollTrigger: { trigger: sectionRef.current, start: "top 68%", end: "bottom 60%", scrub: .7 },
    });
    gsap.fromTo(".topology-incident-chip", { scale: .82, opacity: 0 }, {
      scale: 1,
      opacity: 1,
      ease: "back.out(2)",
      scrollTrigger: { trigger: sectionRef.current, start: "top 52%", toggleActions: "play none none reverse" },
    });
  }, { scope: sectionRef });

  const resetView = () => {
    setSelectedId("database");
    setHoveredId(null);
    setIncidentStage(-1);
    setIsPaused(false);
  };
  const showAll = () => {
    setSelectedId(null);
    setHoveredId(null);
  };
  const simulate = () => {
    setSelectedId("database");
    setHoveredId(null);
    setIncidentStage(0);
    setIsPaused(false);
  };
  const pauseOrResume = () => { if (isRunning || isPaused) setIsPaused((paused) => !paused); };

  return (
    <section className="failure-section topology-section" id="failure" ref={sectionRef}>
      <div className="section-index"><span>01</span><i /><span>SYSTEM ARCHITECTURE / DEPENDENCY MAP</span></div>
      <div className="topology-heading">
        <div><p className="eyebrow">FOLLOW THE DEPENDENCY. FIND THE FAILURE.</p><h2>ONE SYSTEM.<br /><em>CONNECTED<br />FAILURES.</em></h2></div>
        <p>Trace the service relationships behind a production incident. Select any node to inspect its health and see which parts of the system it touches.</p>
      </div>

      <div className="topology-workbench">
        <div className="topology-workbench-header">
          <div className="topology-workbench-title"><span>TRIASE / TOPOLOGY 01</span><strong>CHECKOUT PRODUCTION SYSTEM</strong></div>
          <div className="topology-workbench-stats"><span>07 SERVICES</span><i /><span>{dependencies.length.toString().padStart(2, "0")} DEPENDENCIES</span><i /><span>{impactedCount.toString().padStart(2, "0")} IMPACTED</span><b className="topology-incident-chip">TR-0814-CHK / P1</b></div>
        </div>
        <TopologyControls stage={incidentStage} running={isRunning} paused={isPaused} onReset={resetView} onShowAll={showAll} onSimulate={simulate} onPause={pauseOrResume} />
        <div className="topology-layout">
          <div className="topology-graph-column">
            <div className="topology-canvas" role="group" aria-label="Interactive service dependency topology">
              <svg className="topology-edge-layer" viewBox="0 0 1000 600" preserveAspectRatio="none" aria-hidden="true">
                <defs>
                  <marker id="topology-arrow" markerWidth="9" markerHeight="9" refX="7" refY="4.5" orient="auto"><path d="M0 0L9 4.5L0 9Z" fill="#343A36" /></marker>
                  <marker id="topology-arrow-focus" markerWidth="9" markerHeight="9" refX="7" refY="4.5" orient="auto"><path d="M0 0L9 4.5L0 9Z" fill="#343A36" /></marker>
                  <marker id="topology-arrow-impact" markerWidth="9" markerHeight="9" refX="7" refY="4.5" orient="auto"><path d="M0 0L9 4.5L0 9Z" fill="#8E5144" /></marker>
                </defs>
                {dependencies.map((dependency) => {
                  const focused = Boolean(focusId && (focusId === dependency.from || focusId === dependency.to));
                  const incident = dependency.impactAt !== undefined && incidentStage >= dependency.impactAt;
                  const dimmed = Boolean(focusId && !focused && !incident);
                  const classes = ["topology-edge", focused && "is-focused", incident && "is-incident", dimmed && "is-dimmed"].filter(Boolean).join(" ");
                  return <path key={`${dependency.from}-${dependency.to}`} className={classes} d={dependency.path} pathLength="1" markerEnd={incident ? "url(#topology-arrow-impact)" : "url(#topology-arrow)"} />;
                })}
              </svg>
              {services.map((service) => {
                const status = getStatus(service.id, incidentStage);
                const impact = propagation.findIndex((step) => step.service === service.id);
                const incidentReached = impact >= 0 && incidentStage >= impact;
                return <TopologyNode key={service.id} service={service} status={status} metric={getMetric(service, incidentStage)} selected={selectedId === service.id} related={relatedIds.has(service.id)} dimmed={Boolean(focusId && !relatedIds.has(service.id))} rootCause={service.id === "database" && incidentStage >= 0} impactLabel={incidentReached ? propagation[impact].label : undefined} onSelect={setSelectedId} onHover={setHoveredId} />;
              })}
              <div className="topology-flow-label topology-flow-label-left">DATA STORES</div>
              <div className="topology-flow-label topology-flow-label-right">CUSTOMER IMPACT</div>
            </div>
            <div className="topology-legend" aria-label="Topology legend">
              <span><i className="legend-swatch is-healthy" /> HEALTHY</span>
              <span><i className="legend-swatch is-degraded" /> DEGRADED</span>
              <span><i className="legend-swatch is-critical" /> CRITICAL</span>
              <span><i className="legend-line" /> DEPENDENCY / IMPACT FLOW</span>
            </div>
          </div>
          <aside className="topology-inspector" aria-label="Selected service inspector">
            <div className="topology-inspector-top"><span>NODE INSPECTOR</span><span>LOCAL / READ ONLY</span></div>
            <TopologyInspector service={selectedService} stage={incidentStage} />
            <div className="topology-inspector-foot"><span>LAST SAMPLE</span><strong>14:32:11 UTC+07</strong></div>
          </aside>
        </div>
        <div className="topology-workbench-foot"><span>INCIDENT PATH / DB PRIMARY → PAYMENTS → CHECKOUT → EDGE → CLIENT</span><span>SIMULATION ONLY <b>·</b> NO EXTERNAL ACTIONS</span></div>
      </div>
      <div className="topology-section-foot"><span>THE FAILURE STARTS AT THE POOL. THE IMPACT DOESN’T STOP THERE.</span><span>7 NODES <b>·</b> {impactedCount} IMPACTED <b>·</b> EVIDENCE CONNECTED</span></div>
    </section>
  );
}
