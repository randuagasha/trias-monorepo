"use client";

import { useCallback, useEffect, useRef, useState, type PointerEvent } from "react";
import { AnimatePresence, motion, useMotionValue, useSpring, useTransform } from "motion/react";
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

const svgNumber = (value: number) => Number(value.toFixed(3)).toString();

function pointOnCircle(angle: number, radius: number) {
  const radians = (angle * Math.PI) / 180;
  return {
    x: Number((250 + Math.cos(radians) * radius).toFixed(3)),
    y: Number((250 + Math.sin(radians) * radius).toFixed(3)),
  };
}

function ringSegment(start: number, end: number, outer: number, inner: number) {
  const outerStart = pointOnCircle(start, outer);
  const outerEnd = pointOnCircle(end, outer);
  const innerEnd = pointOnCircle(end, inner);
  const innerStart = pointOnCircle(start, inner);
  return `M ${svgNumber(outerStart.x)} ${svgNumber(outerStart.y)} A ${outer} ${outer} 0 0 1 ${svgNumber(outerEnd.x)} ${svgNumber(outerEnd.y)} L ${svgNumber(innerEnd.x)} ${svgNumber(innerEnd.y)} A ${inner} ${inner} 0 0 0 ${svgNumber(innerStart.x)} ${svgNumber(innerStart.y)} Z`;
}

type IncidentCoreProps = {
  activeStage: number;
  onStageChange: (stage: number) => void;
};

type TooltipPosition = { left: number; top: number };

function placeTooltip(wrapper: DOMRect, segment: DOMRect, panel: DOMRect, stageIndex: number): TooltipPosition {
  const padding = 8;
  const bottomReserve = 48;
  const gap = 14;
  const width = panel.width;
  const height = panel.height;
  const anchorX = (segment.left + segment.right) / 2 - wrapper.left;
  const anchorY = (segment.top + segment.bottom) / 2 - wrapper.top;
  const centerX = wrapper.width / 2;
  const centerY = wrapper.height / 2;
  const dx = anchorX - centerX;
  const dy = anchorY - centerY;
  const cornerSide = stageIndex === 0 || stageIndex >= 3 ? "right" : "left";
  const candidates = [
    { side: cornerSide, left: cornerSide === "right" ? wrapper.width - width - padding : padding, top: padding, corner: true },
    { side: "right", left: segment.right - wrapper.left + gap - 1, top: anchorY - height / 2 },
    { side: "left", left: segment.left - wrapper.left - width - gap + 1, top: anchorY - height / 2 },
    { side: "bottom", left: anchorX - width / 2, top: segment.bottom - wrapper.top + gap - 1 },
    { side: "top", left: anchorX - width / 2, top: segment.top - wrapper.top - height - gap + 1 },
  ];

  const ranked = candidates.map((candidate) => {
    const left = Math.max(padding, Math.min(candidate.left, wrapper.width - width - padding));
    const top = Math.max(padding, Math.min(candidate.top, wrapper.height - height - bottomReserve));
    const centerBox = {
      left: centerX - wrapper.width * 0.19,
      right: centerX + wrapper.width * 0.19,
      top: centerY - wrapper.height * 0.19,
      bottom: centerY + wrapper.height * 0.19,
    };
    const intersectsCore = left < centerBox.right && left + width > centerBox.left && top < centerBox.bottom && top + height > centerBox.top;
    const unclampedDistance = Math.hypot(left - candidate.left, top - candidate.top);
    const outwardScore = -(dx * (candidate.side === "right" ? 1 : candidate.side === "left" ? -1 : 0) + dy * (candidate.side === "bottom" ? 1 : candidate.side === "top" ? -1 : 0));
    const overlapsSegment = left < segment.right - wrapper.left && left + width > segment.left - wrapper.left && top < segment.bottom - wrapper.top && top + height > segment.top - wrapper.top;
    return { left, top, score: (intersectsCore ? 10000 : 0) + (overlapsSegment ? 10000 : 0) + unclampedDistance * 5 + outwardScore - (candidate.corner ? Math.min(wrapper.width, 400) * 40 : 0) };
  });

  const best = ranked.reduce((winner, candidate) => candidate.score < winner.score ? candidate : winner);
  return { left: best.left, top: best.top };
}

export function IncidentCore({ activeStage, onStageChange }: IncidentCoreProps) {
  const shellRef = useRef<HTMLDivElement>(null);
  const tooltipRef = useRef<HTMLDivElement>(null);
  const segmentRefs = useRef<Array<SVGGElement | null>>([]);
  const replayRef = useRef<gsap.core.Timeline | null>(null);
  const [reduceMotion, setReduceMotion] = useState(false);
  const [motionPreferenceReady, setMotionPreferenceReady] = useState(false);
  const pointerX = useMotionValue(0);
  const pointerY = useMotionValue(0);
  const tiltX = useSpring(useTransform(pointerY, [-1, 1], [2.5, -2.5]), { stiffness: 90, damping: 22, mass: .5 });
  const tiltY = useSpring(useTransform(pointerX, [-1, 1], [-2.5, 2.5]), { stiffness: 90, damping: 22, mass: .5 });
  const shiftX = useSpring(useTransform(pointerX, [-1, 1], [-3, 3]), { stiffness: 75, damping: 22 });
  const shiftY = useSpring(useTransform(pointerY, [-1, 1], [-3, 3]), { stiffness: 75, damping: 22 });
  const [hoveredStage, setHoveredStage] = useState<number | null>(null);
  const [nearSource, setNearSource] = useState<number | null>(null);
  const [tooltipPosition, setTooltipPosition] = useState<TooltipPosition | null>(null);

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const updatePreference = () => {
      setReduceMotion(media.matches);
      setMotionPreferenceReady(true);
    };
    updatePreference();
    media.addEventListener("change", updatePreference);
    return () => media.removeEventListener("change", updatePreference);
  }, []);

  useGSAP(() => {
    if (!motionPreferenceReady || reduceMotion) return;
    const sequence = gsap.timeline({ defaults: { ease: "power3.out" } });
    sequence
      .fromTo(".core-svg", { opacity: 0 }, { opacity: 1, duration: .55 })
      .fromTo(".core-segment", { opacity: 0, scale: .96 }, { opacity: 1, scale: 1, duration: .38, stagger: .07 }, "-=.22")
      .fromTo(".core-source", { opacity: 0, scale: .9 }, { opacity: 1, scale: 1, duration: .28, stagger: .06 }, "-=.18")
      .fromTo(".core-annotation", { opacity: 0, y: 5 }, { opacity: 1, y: 0, duration: .26, stagger: .05 }, "-=.16")
      .fromTo(".signal-particle", { opacity: 0, scale: .5 }, { opacity: 1, scale: 1, duration: .2 }, "-=.12");
  }, { scope: shellRef, dependencies: [motionPreferenceReady, reduceMotion] });

  useEffect(() => () => { replayRef.current?.kill(); }, []);

  const updateTooltipPosition = useCallback(() => {
    const wrapper = shellRef.current;
    const panel = tooltipRef.current;
    const segment = segmentRefs.current[hoveredStage ?? activeStage];
    if (!wrapper || !panel || !segment) return;
    const wrapperRect = wrapper.getBoundingClientRect();
    const segmentRect = segment.getBoundingClientRect();
    const panelRect = panel.getBoundingClientRect();
    if (!wrapperRect.width || !wrapperRect.height || !panelRect.width || !panelRect.height) return;
    setTooltipPosition(placeTooltip(wrapperRect, segmentRect, panelRect, hoveredStage ?? activeStage));
  }, [activeStage, hoveredStage]);

  useEffect(() => {
    updateTooltipPosition();
    const wrapper = shellRef.current;
    const panel = tooltipRef.current;
    const segment = segmentRefs.current[hoveredStage ?? activeStage];
    if (!wrapper || !panel || !segment) return;
    const observer = new ResizeObserver(updateTooltipPosition);
    observer.observe(wrapper);
    observer.observe(panel);
    observer.observe(segment);
    window.addEventListener("resize", updateTooltipPosition);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", updateTooltipPosition);
    };
  }, [activeStage, hoveredStage, updateTooltipPosition]);

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (reduceMotion || event.pointerType === "touch") return;
    const bounds = event.currentTarget.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;
    const clamp = (value: number) => Math.max(-1, Math.min(1, value));
    const x = clamp(((event.clientX - bounds.left) / bounds.width) * 2 - 1);
    const y = clamp(((event.clientY - bounds.top) / bounds.height) * 2 - 1);
    pointerX.set(x);
    pointerY.set(y);
    const closest = sources.findIndex((source) => {
      const position = pointOnCircle(source.angle, 222);
      const sourceX = (position.x / 500) * bounds.width;
      const sourceY = (position.y / 500) * bounds.height;
      return Math.hypot(event.clientX - bounds.left - sourceX, event.clientY - bounds.top - sourceY) < 64;
    });
    const nextSource = closest >= 0 ? closest : null;
    setNearSource((current) => current === nextSource ? current : nextSource);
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
    stages.forEach((_, index) => {
      const segment = segmentRefs.current[index];
      if (!segment) return;
      const position = index * .48;
      sequence.call(() => onStageChange(index), [], position);
      sequence.to(segment, { opacity: .72, duration: .12 }, position);
      sequence.to(segment, { opacity: 1, duration: .2 }, position + .12);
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
          <g className="core-links">{sources.map((source, index) => { const point = pointOnCircle(source.angle, 222); return <path className={`core-link ${selectedStage === index ? "stage-connected" : ""} ${nearSource === index ? "source-near" : ""}`} key={source.name} d={`M250 250 L${svgNumber(point.x)} ${svgNumber(point.y)}`} />; })}</g>
          <g className="core-segments">{stages.map((stage, index) => {
            const start = -126 + index * 72;
            const end = start + 65;
            const midpoint = (start + end) / 2;
            const label = pointOnCircle(midpoint, 151);
            const isActive = selectedStage === index;
            return <g className={`core-segment core-segment-${index} ${isActive ? "is-active" : ""}`} key={stage.code} ref={(node) => { segmentRefs.current[index] = node; }} onPointerEnter={(event) => { if (event.pointerType !== "touch") setHoveredStage(index); }} onFocus={() => setHoveredStage(index)} onBlur={() => setHoveredStage(null)}>
              <path d={ringSegment(start, end, 187, 116)} tabIndex={0} role="button" aria-label={`${stage.name}: ${stage.detail}`} aria-pressed={activeStage === index} aria-describedby="incident-stage-tooltip" onClick={() => onStageChange(index)} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); onStageChange(index); } }} />
              <text x={svgNumber(label.x)} y={svgNumber(label.y + 3)} textAnchor="middle">{stage.name}</text>
            </g>;
          })}</g>
          <g className="core-sources">{sources.map((source, index) => { const point = pointOnCircle(source.angle, 222); const Icon = source.icon; return <g className={`core-source ${selectedStage === index ? "is-connected" : ""} ${nearSource === index ? "is-near" : ""}`} key={source.name} transform={`translate(${svgNumber(point.x)} ${svgNumber(point.y)})`} onPointerEnter={(event) => { if (event.pointerType !== "touch") setNearSource(index); }} onPointerLeave={() => setNearSource(null)}><circle className="source-halo" r="24" /><circle className="source-node" r="17" /><foreignObject x="-8" y="-8" width="16" height="16"><Icon size={16} aria-hidden="true" /></foreignObject><text y="35" textAnchor="middle">{source.name}</text></g>; })}</g>
          <g className="core-center"><circle className="center-shadow" cx="250" cy="250" r="103" /><circle className="center-face" cx="250" cy="250" r="96" /><circle className="center-hatch" cx="250" cy="250" r="89" /><text x="250" y="224" textAnchor="middle" className="center-label">TRIASE / CORE 01</text><path className="center-rule" d="M213 237H287" /><text x="250" y="264" textAnchor="middle" className="center-status">INCIDENT ACTIVE</text><text x="250" y="285" textAnchor="middle" className="center-meta">P1 · CHECKOUT_FAILURE</text><circle className="center-led" cx="250" cy="306" r="3" /></g>
          <g className="core-ticks">{Array.from({ length: 72 }, (_, index) => { const angle = index * 5 - 90; const a = pointOnCircle(angle, index % 6 === 0 ? 198 : 200); const b = pointOnCircle(angle, 204); return <line key={index} x1={svgNumber(a.x)} y1={svgNumber(a.y)} x2={svgNumber(b.x)} y2={svgNumber(b.y)} />; })}</g>
          <circle className="signal-particle" cx="250" cy="28" r="3" />
        </motion.svg>
        <motion.div className="core-depth depth-front" style={{ x: reduceMotion ? 0 : shiftX, y: reduceMotion ? 0 : shiftY }} />
        <div className="core-annotation annotation-top"><span><i className="core-health" /> SYSTEM STATE</span><strong>INVESTIGATING</strong></div>
        <div className="core-annotation annotation-bottom"><span>INCIDENT ID</span><strong>TR-0814-CHK</strong></div>
        <div className="core-annotation annotation-right"><span>UTC+07</span><strong>14:32:11</strong></div>
      </motion.div>
      <motion.div
        ref={tooltipRef}
        id="incident-stage-tooltip"
        className="core-stage-tooltip"
        role="tooltip"
        aria-live="polite"
        initial={false}
        animate={{ left: tooltipPosition?.left ?? "50%", top: tooltipPosition?.top ?? "50%", x: tooltipPosition ? 0 : "-50%", y: tooltipPosition ? 0 : "-50%" }}
        transition={reduceMotion ? { duration: 0 } : { type: "spring", stiffness: 250, damping: 28, mass: .72 }}
      >
        <span className="core-tooltip-index">{stages[selectedStage].code}<i> / STAGE {String(selectedStage + 1).padStart(2, "0")}</i></span>
        <AnimatePresence mode="wait" initial={false}>
          <motion.div className="core-tooltip-copy" key={selectedStage} initial={reduceMotion ? false : { opacity: 0, y: 5 }} animate={{ opacity: 1, y: 0 }} exit={reduceMotion ? undefined : { opacity: 0, y: -4 }} transition={{ duration: .16 }}>
            <strong>{stages[selectedStage].name}</strong>
            <p>{stages[selectedStage].detail}</p>
            <span className="stage-metric">{stages[selectedStage].metric}</span>
          </motion.div>
        </AnimatePresence>
      </motion.div>
      <div className="core-controls"><span className="core-control-note"><CircleDot size={12} /> SELECT A SEGMENT</span><button type="button" onClick={replaySequence} aria-label="Replay incident sequence"><RotateCcw size={13} /> REPLAY SEQUENCE</button></div>
      <AnimatePresence>{nearSource !== null && <motion.div className="source-proximity" initial={reduceMotion ? false : { opacity: 0, x: 5 }} animate={{ opacity: 1, x: 0 }} exit={reduceMotion ? undefined : { opacity: 0, x: 3 }} transition={{ duration: reduceMotion ? 0 : .14 }}><span>CONNECTED SIGNAL</span><strong>{sources[nearSource].name}</strong></motion.div>}</AnimatePresence>
      <span className="core-side-label">INCIDENT CORE // INTERACTIVE SYSTEM MAP</span>
      <ShieldCheck className="core-mark" size={15} aria-hidden="true" />
    </div>
  );
}
