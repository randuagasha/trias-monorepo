"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";
import { AnimatePresence, motion, useMotionValue, useReducedMotion, useSpring, useTransform } from "motion/react";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { Activity, CircleDot, GitBranch, Mail, RadioTower, RotateCcw, ServerCog, ShieldCheck } from "lucide-react";

const stages = [
  { name: "DETECT", code: "SIG.01", detail: "Anomaly threshold crossed. Incident classified P1.", metric: "LATENCY +312%" },
  { name: "INVESTIGATE", code: "SIG.02", detail: "Six evidence sources correlated to one trace.", metric: "6 SOURCES / 1 TRACE" },
  { name: "DIAGNOSE", code: "SIG.03", detail: "Connection pool exhausted after deployment dpl_771.", metric: "CONFIDENCE 96.4%" },
  { name: "REMEDIATE", code: "SIG.04", detail: "Patch proposal prepared. No code changed.", metric: "DRAFT READY" },
  { name: "APPROVE", code: "SIG.05", detail: "Tech Lead review required before any external action.", metric: "HUMAN DECISION" },
];

const sources = [
  { name: "GITHUB", icon: GitBranch, angle: -90 },
  { name: "APP LOGS", icon: ServerCog, angle: -18 },
  { name: "MONITOR", icon: Activity, angle: 54 },
  { name: "DEPLOY", icon: RadioTower, angle: 126 },
  { name: "CLIENT", icon: Mail, angle: 198 },
];

function pointOnCircle(angle: number, radius: number) {
  const radians = (angle * Math.PI) / 180;
  return { x: 250 + Math.cos(radians) * radius, y: 250 + Math.sin(radians) * radius };
}

function ringSegment(start: number, end: number, outer: number, inner: number) {
  const outerStart = pointOnCircle(start, outer);
  const outerEnd = pointOnCircle(end, outer);
  const innerEnd = pointOnCircle(end, inner);
  const innerStart = pointOnCircle(start, inner);
  return `M ${outerStart.x} ${outerStart.y} A ${outer} ${outer} 0 0 1 ${outerEnd.x} ${outerEnd.y} L ${innerEnd.x} ${innerEnd.y} A ${inner} ${inner} 0 0 0 ${innerStart.x} ${innerStart.y} Z`;
}

type IncidentCoreProps = {
  activeStage: number;
  onStageChange: (stage: number) => void;
};

export function IncidentCore({ activeStage, onStageChange }: IncidentCoreProps) {
  const shellRef = useRef<HTMLDivElement>(null);
  const replayRef = useRef<gsap.core.Timeline | null>(null);
  const reduceMotion = useReducedMotion();
  const pointerX = useMotionValue(0);
  const pointerY = useMotionValue(0);
  const tiltX = useSpring(useTransform(pointerY, [-1, 1], [7, -7]), { stiffness: 75, damping: 18, mass: .5 });
  const tiltY = useSpring(useTransform(pointerX, [-1, 1], [-8, 8]), { stiffness: 75, damping: 18, mass: .5 });
  const shiftX = useSpring(useTransform(pointerX, [-1, 1], [-10, 10]), { stiffness: 65, damping: 20 });
  const shiftY = useSpring(useTransform(pointerY, [-1, 1], [-10, 10]), { stiffness: 65, damping: 20 });
  const [hoveredStage, setHoveredStage] = useState<number | null>(null);
  const [nearSource, setNearSource] = useState<number | null>(null);

  useGSAP(() => {
    if (reduceMotion) return;
    const sequence = gsap.timeline({ defaults: { ease: "power3.out" } });
    sequence
      .fromTo(".core-shell", { opacity: 0, scale: .84, rotateZ: -10 }, { opacity: 1, scale: 1, rotateZ: 0, duration: .65 })
      .fromTo(".core-segment", { opacity: 0, scale: .8, rotate: -18 }, { opacity: 1, scale: 1, rotate: 0, duration: .5, stagger: .085 }, "-=.3")
      .fromTo(".core-source", { opacity: 0, scale: .65 }, { opacity: 1, scale: 1, duration: .34, stagger: .075 }, "-=.27")
      .fromTo(".core-annotation", { opacity: 0, x: 8 }, { opacity: 1, x: 0, duration: .35, stagger: .06 }, "-=.25");
  }, { scope: shellRef, dependencies: [reduceMotion] });

  useEffect(() => () => { replayRef.current?.kill(); }, []);

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (reduceMotion || event.pointerType === "touch") return;
    const bounds = event.currentTarget.getBoundingClientRect();
    const x = ((event.clientX - bounds.left) / bounds.width) * 2 - 1;
    const y = ((event.clientY - bounds.top) / bounds.height) * 2 - 1;
    pointerX.set(x);
    pointerY.set(y);
    const closest = sources.findIndex((source) => {
      const position = pointOnCircle(source.angle, 222);
      const sourceX = (position.x / 500) * bounds.width;
      const sourceY = (position.y / 500) * bounds.height;
      return Math.hypot(event.clientX - bounds.left - sourceX, event.clientY - bounds.top - sourceY) < 64;
    });
    setNearSource(closest >= 0 ? closest : null);
  };

  const resetPointer = () => {
    pointerX.set(0);
    pointerY.set(0);
    setNearSource(null);
    setHoveredStage(null);
  };

  const replaySequence = () => {
    replayRef.current?.kill();
    const sequence = gsap.timeline();
    replayRef.current = sequence;
    stages.forEach((stage, index) => {
      sequence.call(() => onStageChange(index), [], index === 0 ? 0 : "+=.43");
      sequence.to(`.core-segment-${index}`, { opacity: .4, duration: .12 }, "<");
      sequence.to(`.core-segment-${index}`, { opacity: 1, duration: .18 });
    });
  };

  const selectedStage = hoveredStage ?? activeStage;

  return (
    <div className="incident-core-wrap" ref={shellRef} onPointerMove={handlePointerMove} onPointerLeave={resetPointer}>
      <motion.div className="incident-core" style={{ rotateX: reduceMotion ? 0 : tiltX, rotateY: reduceMotion ? 0 : tiltY }}>
        <motion.div className="core-depth depth-back" style={{ x: reduceMotion ? 0 : shiftX, y: reduceMotion ? 0 : shiftY }} />
        <motion.svg className="core-svg" viewBox="0 0 500 500" role="group" aria-label="Interactive five-stage incident investigation core">
          <circle className="core-orbit orbit-outer" cx="250" cy="250" r="236" />
          <circle className="core-orbit orbit-inner" cx="250" cy="250" r="202" />
          <circle className="core-orbit orbit-dash" cx="250" cy="250" r="112" />
          <g className="core-links">{sources.map((source, index) => { const point = pointOnCircle(source.angle, 222); return <path className={`core-link ${selectedStage === index ? "stage-connected" : ""} ${nearSource === index ? "source-near" : ""}`} key={source.name} d={`M250 250 L${point.x} ${point.y}`} />; })}</g>
          <g className="core-segments">{stages.map((stage, index) => {
            const start = -126 + index * 72;
            const end = start + 65;
            const midpoint = (start + end) / 2;
            const label = pointOnCircle(midpoint, 151);
            const isActive = selectedStage === index;
            const nudge = isActive ? pointOnCircle(midpoint, 7) : { x: 0, y: 0 };
            return <g className={`core-segment core-segment-${index} ${isActive ? "is-active" : ""}`} key={stage.code} transform={`translate(${nudge.x} ${nudge.y})`} onMouseEnter={() => setHoveredStage(index)} onFocus={() => setHoveredStage(index)} onMouseLeave={() => setHoveredStage(null)}>
              <path d={ringSegment(start, end, 187, 116)} tabIndex={0} role="button" aria-label={`${stage.name}: ${stage.detail}`} aria-pressed={activeStage === index} onClick={() => onStageChange(index)} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); onStageChange(index); } }} />
              <text x={label.x} y={label.y + 3} textAnchor="middle">{stage.name}</text>
            </g>;
          })}</g>
          <g className="core-sources">{sources.map((source, index) => { const point = pointOnCircle(source.angle, 222); const Icon = source.icon; return <g className={`core-source ${selectedStage === index ? "is-connected" : ""} ${nearSource === index ? "is-near" : ""}`} key={source.name} transform={`translate(${point.x} ${point.y})`} onMouseEnter={() => setNearSource(index)} onMouseLeave={() => setNearSource(null)}><circle className="source-halo" r="24" /><circle className="source-node" r="17" /><foreignObject x="-8" y="-8" width="16" height="16"><Icon size={16} aria-hidden="true" /></foreignObject><text y="35" textAnchor="middle">{source.name}</text></g>; })}</g>
          <g className="core-center"><circle className="center-shadow" cx="250" cy="250" r="103" /><circle className="center-face" cx="250" cy="250" r="96" /><circle className="center-hatch" cx="250" cy="250" r="89" /><text x="250" y="224" textAnchor="middle" className="center-label">TRIASE / CORE 01</text><path className="center-rule" d="M213 237H287" /><text x="250" y="264" textAnchor="middle" className="center-status">INCIDENT ACTIVE</text><text x="250" y="285" textAnchor="middle" className="center-meta">P1 · CHECKOUT_FAILURE</text><circle className="center-led" cx="250" cy="306" r="3" /></g>
          <g className="core-ticks">{Array.from({ length: 72 }, (_, index) => { const angle = index * 5 - 90; const a = pointOnCircle(angle, index % 6 === 0 ? 198 : 200); const b = pointOnCircle(angle, 204); return <line key={index} x1={a.x} y1={a.y} x2={b.x} y2={b.y} />; })}</g>
          {!reduceMotion && <circle className="signal-particle" r="3"><animateMotion dur="4.2s" repeatCount="indefinite" path="M250 250 L250 28" /></circle>}
        </motion.svg>
        <motion.div className="core-depth depth-front" style={{ x: reduceMotion ? 0 : shiftX, y: reduceMotion ? 0 : shiftY }} />
        <div className="core-annotation annotation-top"><span><i className="core-health" /> SYSTEM STATE</span><strong>INVESTIGATING</strong></div>
        <div className="core-annotation annotation-bottom"><span>INCIDENT ID</span><strong>TR-0814-CHK</strong></div>
        <div className="core-annotation annotation-right"><span>UTC+07</span><strong>14:32:11</strong></div>
      </motion.div>
      <div className="core-stage-readout" aria-live="polite"><span className="mono">{stages[selectedStage].code}</span><strong>{stages[selectedStage].name}</strong><p>{stages[selectedStage].detail}</p><span className="stage-metric">{stages[selectedStage].metric}</span></div>
      <div className="core-controls"><span className="core-control-note"><CircleDot size={12} /> SELECT A SEGMENT</span><button type="button" onClick={replaySequence} aria-label="Replay incident sequence"><RotateCcw size={13} /> REPLAY SEQUENCE</button></div>
      <AnimatePresence>{nearSource !== null && <motion.div className="source-proximity" initial={{ opacity: 0, x: 7 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 5 }} transition={{ duration: .16 }}><span>CONNECTED SIGNAL</span><strong>{sources[nearSource].name}</strong></motion.div>}</AnimatePresence>
      <span className="core-side-label">INCIDENT CORE // INTERACTIVE SYSTEM MAP</span>
      <ShieldCheck className="core-mark" size={15} aria-hidden="true" />
    </div>
  );
}
