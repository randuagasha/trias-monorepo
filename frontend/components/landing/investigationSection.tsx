"use client";

import { useReducedMotionPreference } from "@/lib/use-reduced-motion-preference";

import { useRef, useState, type CSSProperties } from "react";
import { motion } from "motion/react";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import {
  ArrowRight,
  Check,
  CircleDot,
  Fingerprint,
  GitBranch,
  Search,
  ShieldCheck,
  Wrench,
} from "lucide-react";

gsap.registerPlugin(ScrollTrigger);

const stages = [
  {
    name: "DETECT",
    key: "01",
    icon: CircleDot,
    title: "Signal found.",
    text: "An anomaly becomes an incident. Impact, severity, and scope emerge from the signal.",
    output: "P1 / CHECKOUT_FAILURE",
    detail: "p95 latency +312% · 42 failed requests",
  },
  {
    name: "INVESTIGATE",
    key: "02",
    icon: Search,
    title: "Evidence gathered.",
    text: "Logs, traces, and deployment history join a single timeline with shared context.",
    output: "6 SOURCES CORRELATED",
    detail: "trace_id tr_8f0a2c · deploy dpl_771",
  },
  {
    name: "DIAGNOSE",
    key: "03",
    icon: Fingerprint,
    title: "Cause connected.",
    text: "The investigation follows the failure across service boundaries to the change that triggered it.",
    output: "CONNECTION POOL EXHAUSTION",
    detail: "Worker concurrency increased 3×; pool stayed at 12.",
  },
  {
    name: "REMEDIATE",
    key: "04",
    icon: Wrench,
    title: "A fix prepared.",
    text: "A proposed patch and communication drafts are assembled for Tech Lead review.",
    output: "PATCH DRAFT READY",
    detail: "Pool limit 12 → 24 · no code changed",
  },
  {
    name: "APPROVE",
    key: "05",
    icon: ShieldCheck,
    title: "A human decides.",
    text: "A Tech Lead reviews the evidence and chooses whether a proposed external action can proceed.",
    output: "AWAITING TECH LEAD",
    detail: "No action executes without explicit approval.",
  },
];

export function InvestigationSection() {
  const sectionRef = useRef<HTMLElement>(null);
  const storyRef = useRef<HTMLDivElement>(null);
  const progressRef = useRef<HTMLDivElement>(null);
  const scrollTriggerRef = useRef<ScrollTrigger | null>(null);
  const [active, setActive] = useState(0);
  const reduceMotion = useReducedMotionPreference();
  const current = stages[active];

  useGSAP(
    () => {
      if (reduceMotion) return;

      const media = gsap.matchMedia();
      let disposed = false;

      media.add("(min-width: 900px) and (min-height: 720px)", () => {
        const playhead = { progress: 0 };
        const syncStage = () => {
          const next = Math.min(
            stages.length - 1,
            Math.floor(playhead.progress * stages.length),
          );
          setActive((previous) => (previous === next ? previous : next));
        };

        const timeline = gsap.timeline({
          scrollTrigger: {
            trigger: storyRef.current,
            start: "top top+=76",
            end: () =>
              `+=${Math.max(640, Math.min(1160, Math.round(window.innerHeight * 1.05)))}`,
            pin: storyRef.current,
            pinSpacing: true,
            scrub: 0.7,
            anticipatePin: 1,
            invalidateOnRefresh: true,
            onRefresh: (self) => {
              playhead.progress = self.progress;
              syncStage();
            },
          },
        });

        timeline.to(playhead, { progress: 1, duration: 1, ease: "none", onUpdate: syncStage });
        scrollTriggerRef.current = timeline.scrollTrigger ?? null;

        return () => {
          if (scrollTriggerRef.current === timeline.scrollTrigger)
            scrollTriggerRef.current = null;
          timeline.scrollTrigger?.kill();
          timeline.kill();
        };
      });

      document.fonts?.ready.then(() => {
        if (!disposed) ScrollTrigger.refresh(true);
      });

      return () => {
        disposed = true;
        media.revert();
      };
    },
    { scope: sectionRef, dependencies: [reduceMotion], revertOnUpdate: true },
  );

  const selectStage = (index: number) => {
    const trigger = scrollTriggerRef.current;
    if (trigger) {
      const progress = (index + 0.5) / stages.length;
      window.scrollTo({
        top: trigger.start + (trigger.end - trigger.start) * progress,
        behavior: reduceMotion ? "auto" : "smooth",
      });
      return;
    }
    setActive(index);
  };

  const nextStage = () => selectStage((active + 1) % stages.length);

  return (
    <section className="sequence-section" id="sequence" ref={sectionRef}>
      <div className="sequence-story" ref={storyRef}>
        <div className="sequence-heading" data-scroll-reveal="rise">
          <div>
            <p className="eyebrow">EVIDENCE, IN ORDER.</p>
            <h2>
              FROM SIGNAL
              <br />
              <span>TO ROOT CAUSE.</span>
            </h2>
          </div>
          <p>
            Five movements. One accountable investigation. Scroll through the sequence or select
            a stage to inspect its output.
          </p>
        </div>
        <div className="sequence-layout">
          <div className="sequence-rail">
            <div className="sequence-rail-label">
              <span>INVESTIGATION PATH</span>
              <span>TR.001</span>
            </div>
            <div className="sequence-track">
              <div
                className="sequence-progress"
                ref={progressRef}
                style={{ "--sequence-progress": active / (stages.length - 1) } as CSSProperties}
              />
              {stages.map((stage, index) => {
                const Icon = stage.icon;
                return (
                  <button
                    className={`sequence-stop ${active === index ? "active" : ""} ${index < active ? "passed" : ""}`}
                    key={stage.key}
                    onClick={() => selectStage(index)}
                    aria-current={active === index ? "step" : undefined}
                  >
                    <span className="sequence-stop-number">{stage.key}</span>
                    <span className="sequence-stop-icon">
                      <Icon size={17} strokeWidth={1.5} />
                    </span>
                    <span className="sequence-stop-name">{stage.name}</span>
                    {index < active && <Check className="sequence-stop-check" size={13} />}
                  </button>
                );
              })}
            </div>
            <div className="sequence-rail-foot">
              <span>DETECTION</span>
              <span>HUMAN AUTHORITY</span>
            </div>
          </div>
          <div className="sequence-readout" aria-live="polite">
            <motion.div
              className="sequence-stage-content"
              key={current.key}
              initial={reduceMotion ? false : { clipPath: "inset(0 0 0 18%)", opacity: 0.65 }}
              animate={{ clipPath: "inset(0 0 0 0)", opacity: 1 }}
              transition={{ duration: reduceMotion ? 0 : 0.34, ease: [0.22, 0.7, 0.2, 1] }}
            >
              <div className="sequence-readout-top">
                <span>STAGE / {current.key}</span>
                <span>TRIASE INVESTIGATION CORE</span>
              </div>
              <div className="sequence-readout-body">
                <div className="sequence-watermark">{current.key}</div>
                <span className="sequence-marker">
                  <current.icon size={20} strokeWidth={1.4} />
                </span>
                <h3>{current.title}</h3>
                <p>{current.text}</p>
                <div className="sequence-output">
                  <span className="eyebrow">SIMULATED OUTPUT</span>
                  <strong>{current.output}</strong>
                  <span>{current.detail}</span>
                </div>
              </div>
              <div className="sequence-readout-bottom">
                <span>
                  <i className="live-dot" /> LOCAL DEMO STATE
                </span>
                <button onClick={nextStage}>
                  NEXT STAGE <ArrowRight size={14} />
                </button>
              </div>
            </motion.div>
          </div>
        </div>
      </div>
      <div className="sequence-foot">
        <GitBranch size={14} />
        <span>
          Every conclusion carries its evidence. Every external action waits for a human.
        </span>
        <span className="mono">5 / 5 STAGES</span>
      </div>
    </section>
  );
}
