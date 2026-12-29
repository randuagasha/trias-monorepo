"use client";

import { useCallback, useEffect, useRef, useState, type PointerEvent } from "react";
import { AnimatePresence, motion, useMotionValue, useSpring, useTransform } from "motion/react";
import gsap from "gsap";
import {
  Activity,
  CircleDot,
  GitBranch,
  Mail,
  RadioTower,
  RotateCcw,
  ServerCog,
  ShieldCheck,
} from "lucide-react";

const stages = [
  {
    name: "DETECT",
    code: "SIG.01",
    detail: "Anomaly threshold crossed. Incident classified P1.",
    metric: "LATENCY +312%",
  },
  {
    name: "INVESTIGATE",
    code: "SIG.02",
    detail: "Six evidence sources correlated to one trace.",
    metric: "6 SOURCES / 1 TRACE",
  },
  {
    name: "DIAGNOSE",
    code: "SIG.03",
    detail: "Connection pool exhausted after deployment dpl_771.",
    metric: "CONFIDENCE 96.4%",
  },
  {
    name: "REMEDIATE",
    code: "SIG.04",
    detail: "Patch proposal prepared. No code changed.",
    metric: "DRAFT READY",
  },
  {
    name: "APPROVE",
    code: "SIG.05",
    detail: "Tech Lead review required before any external action.",
    metric: "HUMAN DECISION",
  },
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

const sourceNodes = sources.map((source) => ({
  ...source,
  point: pointOnCircle(source.angle, 222),
}));

const stageSegments = stages.map((stage, index) => {
  const start = -126 + index * 72;
  const end = start + 65;
  const middle = (start + end) / 2;
  return {
    ...stage,
    path: ringSegment(start, end, 187, 116),
    label: pointOnCircle(middle, 151),
    // Follow the ring while keeping the bottom labels upright.
    labelAngle: middle + (middle > 0 && middle < 180 ? -90 : 90),
  };
});

const ticks = Array.from({ length: 72 }, (_, index) => {
  const angle = index * 5 - 90;
  return {
    start: pointOnCircle(angle, index % 6 === 0 ? 198 : 200),
    end: pointOnCircle(angle, 204),
  };
});

export function IncidentCore() {
  const shellRef = useRef<HTMLDivElement>(null);
  const segmentRefs = useRef<Array<SVGGElement | null>>([]);
  const replayRef = useRef<gsap.core.Timeline | null>(null);
  const pendingPointer = useRef({ x: 0, y: 0 });
  const pointerFrame = useRef<number | null>(null);
  const [activeStage, setActiveStage] = useState(0);
  const [reduceMotion, setReduceMotion] = useState(false);
  const pointerX = useMotionValue(0);
  const pointerY = useMotionValue(0);
  const tiltX = useSpring(useTransform(pointerY, [-1, 1], [2.5, -2.5]), {
    stiffness: 90,
    damping: 22,
    mass: 0.5,
  });
  const tiltY = useSpring(useTransform(pointerX, [-1, 1], [-2.5, 2.5]), {
    stiffness: 90,
    damping: 22,
    mass: 0.5,
  });
  const shiftX = useSpring(useTransform(pointerX, [-1, 1], [-3, 3]), {
    stiffness: 75,
    damping: 22,
  });
  const shiftY = useSpring(useTransform(pointerY, [-1, 1], [-3, 3]), {
    stiffness: 75,
    damping: 22,
  });
  const [hoveredStage, setHoveredStage] = useState<number | null>(null);
  const [nearSource, setNearSource] = useState<number | null>(null);

  useEffect(() => {
    const hero = shellRef.current?.closest<HTMLElement>("[data-hero-entrance]");
    if (!hero || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const finishEntrance = () => {
      hero.dataset.heroEntrance = "complete";
    };
    if (window.scrollY > 0) {
      finishEntrance();
      return;
    }

    const stopListening = () => window.removeEventListener("scroll", finishEntrance);
    window.addEventListener("scroll", finishEntrance, { passive: true, once: true });
    const timer = window.setTimeout(stopListening, 550);
    return () => {
      window.clearTimeout(timer);
      stopListening();
    };
  }, []);

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const updatePreference = () => setReduceMotion(media.matches);
    updatePreference();
    media.addEventListener("change", updatePreference);
    return () => media.removeEventListener("change", updatePreference);
  }, []);

  const cancelPointerFrame = useCallback(() => {
    if (pointerFrame.current === null) return;
    cancelAnimationFrame(pointerFrame.current);
    pointerFrame.current = null;
  }, []);

  useEffect(() => cancelPointerFrame, [cancelPointerFrame, reduceMotion]);

  useEffect(
    () => () => {
      replayRef.current?.kill();
    },
    [],
  );

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (reduceMotion || event.pointerType === "touch") return;
    pendingPointer.current.x = event.clientX;
    pendingPointer.current.y = event.clientY;
    if (pointerFrame.current !== null) return;

    pointerFrame.current = requestAnimationFrame(() => {
      pointerFrame.current = null;
      const bounds = shellRef.current?.getBoundingClientRect();
      if (!bounds?.width || !bounds.height) return;

      const { x, y } = pendingPointer.current;
      const localX = x - bounds.left;
      const localY = y - bounds.top;
      const clamp = (value: number) => Math.max(-1, Math.min(1, value));
      pointerX.set(clamp((localX / bounds.width) * 2 - 1));
      pointerY.set(clamp((localY / bounds.height) * 2 - 1));

      const closest = sourceNodes.findIndex(({ point }) => {
        const sourceX = (point.x / 500) * bounds.width;
        const sourceY = (point.y / 500) * bounds.height;
        return Math.hypot(localX - sourceX, localY - sourceY) < 64;
      });
      const nextSource = closest >= 0 ? closest : null;
      setNearSource((current) => (current === nextSource ? current : nextSource));
    });
  };

  const resetPointer = () => {
    cancelPointerFrame();
    pointerX.set(0);
    pointerY.set(0);
    setNearSource(null);
    setHoveredStage(null);
  };

  const replaySequence = () => {
    replayRef.current?.kill();
    if (reduceMotion) {
      setActiveStage(stages.length - 1);
      return;
    }
    const sequence = gsap.timeline();
    replayRef.current = sequence;
    stages.forEach((_, index) => {
      const segment = segmentRefs.current[index];
      if (!segment) return;
      const position = index * 0.68;
      sequence.call(() => setActiveStage(index), [], position);
      sequence.to(segment, { opacity: 0.72, duration: 0.18 }, position);
      sequence.to(segment, { opacity: 1, duration: 0.32 }, position + 0.18);
    });
  };

  const selectedStage = hoveredStage ?? activeStage;

  return (
    <div
      className="incident-core-wrap"
      ref={shellRef}
      onPointerMove={handlePointerMove}
      onPointerLeave={resetPointer}
    >
      <motion.div
        className="incident-core"
        style={{ rotateX: reduceMotion ? 0 : tiltX, rotateY: reduceMotion ? 0 : tiltY }}
      >
        <motion.div
          className="core-depth depth-back"
          style={{ x: reduceMotion ? 0 : shiftX, y: reduceMotion ? 0 : shiftY }}
        />
        <svg
          className="core-svg"
          viewBox="0 0 500 500"
          role="group"
          aria-label="Interactive five-stage incident investigation core"
        >
          <circle className="core-orbit orbit-outer" cx="250" cy="250" r="236" />
          <circle className="core-orbit orbit-inner" cx="250" cy="250" r="202" />
          <circle className="core-orbit orbit-dash" cx="250" cy="250" r="112" />
          <g className="core-links">
            {sourceNodes.map(({ name, point }, index) => (
              <path
                className={`core-link ${selectedStage === index ? "stage-connected" : ""} ${nearSource === index ? "source-near" : ""}`}
                key={name}
                d={`M250 250 L${svgNumber(point.x)} ${svgNumber(point.y)}`}
              />
            ))}
          </g>
          <g className="core-segments">
            {stageSegments.map((stage, index) => {
              const isActive = selectedStage === index;
              return (
                <g
                  className={`core-segment core-segment-${index} ${isActive ? "is-active" : ""}`}
                  key={stage.code}
                  ref={(node) => {
                    segmentRefs.current[index] = node;
                  }}
                  onPointerEnter={(event) => {
                    if (event.pointerType !== "touch") setHoveredStage(index);
                  }}
                  onFocus={() => setHoveredStage(index)}
                  onBlur={() => setHoveredStage(null)}
                >
                  <path
                    d={stage.path}
                    tabIndex={0}
                    role="button"
                    aria-label={`${stage.name}: ${stage.detail}`}
                    aria-pressed={activeStage === index}
                    aria-describedby="incident-stage-tooltip"
                    onClick={() => setActiveStage(index)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        setActiveStage(index);
                      }
                    }}
                  />
                  <text
                    transform={`translate(${svgNumber(stage.label.x)} ${svgNumber(stage.label.y)}) rotate(${stage.labelAngle})`}
                    dominantBaseline="central"
                    textAnchor="middle"
                  >
                    {stage.name}
                  </text>
                </g>
              );
            })}
          </g>
          <g className="core-sources">
            {sourceNodes.map(({ name, point, icon: Icon }, index) => (
              <g
                className={`core-source ${selectedStage === index ? "is-connected" : ""} ${nearSource === index ? "is-near" : ""}`}
                key={name}
                transform={`translate(${svgNumber(point.x)} ${svgNumber(point.y)})`}
                onPointerEnter={(event) => {
                  if (event.pointerType !== "touch") setNearSource(index);
                }}
                onPointerLeave={() => setNearSource(null)}
              >
                <circle className="source-halo" r="24" />
                <circle className="source-node" r="17" />
                <foreignObject x="-8" y="-8" width="16" height="16">
                  <Icon size={16} aria-hidden="true" />
                </foreignObject>
                <text y="35" textAnchor="middle">
                  {name}
                </text>
              </g>
            ))}
          </g>
          <g className="core-center">
            <circle className="center-shadow" cx="250" cy="250" r="103" />
            <circle className="center-face" cx="250" cy="250" r="96" />
            <circle className="center-hatch" cx="250" cy="250" r="89" />
            <text x="250" y="224" textAnchor="middle" className="center-label">
              TRIASE / CORE 01
            </text>
            <path className="center-rule" d="M213 237H287" />
            <text x="250" y="264" textAnchor="middle" className="center-status">
              INCIDENT ACTIVE
            </text>
            <text x="250" y="285" textAnchor="middle" className="center-meta">
              P1 · CHECKOUT_FAILURE
            </text>
            <circle className="center-led" cx="250" cy="306" r="3" />
          </g>
          <g className="core-ticks">
            {ticks.map(({ start, end }, index) => (
              <line
                key={index}
                x1={svgNumber(start.x)}
                y1={svgNumber(start.y)}
                x2={svgNumber(end.x)}
                y2={svgNumber(end.y)}
              />
            ))}
          </g>
          <circle className="signal-particle" cx="250" cy="28" r="3" />
        </svg>
        <motion.div
          className="core-depth depth-front"
          style={{ x: reduceMotion ? 0 : shiftX, y: reduceMotion ? 0 : shiftY }}
        />
      </motion.div>
      <div className="core-metadata">
        <div className="core-annotation annotation-top">
          <span>
            <i className="core-health" /> SYSTEM STATE
          </span>
          <strong>INVESTIGATING</strong>
        </div>
        <div className="core-annotation annotation-bottom">
          <span>INCIDENT ID</span>
          <strong>TR-0814-CHK</strong>
        </div>
        <div className="core-annotation annotation-right">
          <span>UTC+07</span>
          <strong>14:32:11</strong>
        </div>
      </div>
      <div
        id="incident-stage-tooltip"
        className="core-stage-tooltip"
        aria-live="polite"
      >
        <span className="core-tooltip-index">
          {stages[selectedStage].code}
          <i> / STAGE {String(selectedStage + 1).padStart(2, "0")}</i>
        </span>
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            className="core-tooltip-copy"
            key={selectedStage}
            initial={reduceMotion ? false : { opacity: 0, y: 5 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduceMotion ? undefined : { opacity: 0, y: -4 }}
            transition={{ duration: reduceMotion ? 0 : 0.22 }}
          >
            <strong>{stages[selectedStage].name}</strong>
            <p>{stages[selectedStage].detail}</p>
            <span className="stage-metric">{stages[selectedStage].metric}</span>
          </motion.div>
        </AnimatePresence>
      </div>
      <div className="core-controls">
        <span className="core-control-note">
          <CircleDot size={12} /> SELECT A SEGMENT
        </span>
        <button type="button" onClick={replaySequence} aria-label="Replay incident sequence">
          <RotateCcw size={13} /> REPLAY SEQUENCE
        </button>
      </div>
      <AnimatePresence>
        {nearSource !== null && (
          <motion.div
            className="source-proximity"
            initial={reduceMotion ? false : { opacity: 0, x: 5 }}
            animate={{ opacity: 1, x: 0 }}
            exit={reduceMotion ? undefined : { opacity: 0, x: 3 }}
            transition={{ duration: reduceMotion ? 0 : 0.14 }}
          >
            <span>CONNECTED SIGNAL</span>
            <strong>{sources[nearSource].name}</strong>
          </motion.div>
        )}
      </AnimatePresence>
      <span className="core-side-label">INCIDENT CORE // INTERACTIVE SYSTEM MAP</span>
      <ShieldCheck className="core-mark" size={15} aria-hidden="true" />
    </div>
  );
}
