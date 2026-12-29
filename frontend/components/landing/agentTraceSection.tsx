"use client";

import { useReducedMotionPreference } from "@/lib/use-reduced-motion-preference";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { Check, ChevronDown, RotateCcw } from "lucide-react";

gsap.registerPlugin(ScrollTrigger);

const traces = [
  {
    tool: "logs.search",
    title: "Fetch application logs",
    duration: "0.42s",
    status: "COMPLETE",
    input: 'service="payments-api" level>=error since="14:30"',
    output: "18 matching events. 12 share the connection pool timeout signature.",
  },
  {
    tool: "deploy.history",
    title: "Inspect deployment history",
    duration: "0.31s",
    status: "COMPLETE",
    input: 'service="payments-api" window="2h"',
    output: "Deployment dpl_771 raised worker concurrency from 4 to 12 at 14:29:52 UTC.",
  },
  {
    tool: "trace.inspect",
    title: "Analyze stack trace",
    duration: "0.18s",
    status: "COMPLETE",
    input: 'trace_id="tr_8f0a2c" include_spans=true',
    output: "Pool.acquire() timed out at checkout.ts:184. Database primary remains healthy.",
  },
  {
    tool: "incident.search",
    title: "Search related incidents",
    duration: "0.29s",
    status: "COMPLETE",
    input: 'query="connection pool exhausted" service="payments-api"',
    output:
      "Two related incidents. Both followed deployments that increased worker concurrency.",
  },
  {
    tool: "evidence.synthesis",
    title: "Identify probable root cause",
    duration: "0.67s",
    status: "COMPLETE",
    input: "evidence=[log:18, trace:tr_8f0a2c, deploy:dpl_771]",
    output: "Worker concurrency 12 exceeds the database pool limit of 12. Confidence 96.4%.",
  },
  {
    tool: "remediation.draft",
    title: "Prepare remediation",
    duration: "0.35s",
    status: "REVIEW",
    input: 'proposal="raise pool limit to 24" requires_approval=true',
    output: "Patch draft prepared for review. No code changed. Tech Lead approval required.",
  },
];

export function AgentTraceSection() {
  const sectionRef = useRef<HTMLElement>(null);
  const [expanded, setExpanded] = useState<number | null>(4);
  const [replaying, setReplaying] = useState(false);
  const [replayStep, setReplayStep] = useState(0);
  const [run, setRun] = useState(1);
  const reduceMotion = useReducedMotionPreference();

  useGSAP(
    () => {
      if (reduceMotion) return;
      gsap.fromTo(
        ".trace-row",
        { clipPath: "inset(0 100% 0 0)" },
        {
          clipPath: "inset(0 0% 0 0)",
          stagger: 0.12,
          duration: 0.54,
          ease: "power2.out",
          scrollTrigger: { trigger: sectionRef.current, start: "top 72%" },
        },
      );
    },
    { scope: sectionRef, dependencies: [reduceMotion], revertOnUpdate: true },
  );

  useEffect(() => {
    if (!replaying) return;
    const timer = window.setTimeout(() => {
      const nextStep = replayStep + 1;
      setReplayStep(nextStep);
      setExpanded(nextStep);
      if (nextStep >= traces.length - 1) {
        setReplaying(false);
        setRun((current) => current + 1);
      }
    }, 740);
    return () => window.clearTimeout(timer);
  }, [replaying, replayStep]);

  const replay = () => {
    setReplayStep(0);
    setExpanded(0);
    setReplaying(true);
  };

  return (
    <section className="trace-section" id="trace" ref={sectionRef}>
      <div className="trace-heading" data-scroll-reveal="rise">
        <div>
          <p className="eyebrow">NO HIDDEN STEPS. NO MAGIC.</p>
          <h2>
            EVERY STEP.
            <br />
            <span>EVERY TOOL.</span>
            <br />
            EVERY TRACE.
          </h2>
        </div>
        <p>
          Inspect the inputs, duration, and evidence returned by each simulated tool call. This
          trace is local demo data, not a live agent run.
        </p>
      </div>
      <div className="trace-console">
        <div className="trace-console-top">
          <div>
            <span className="trace-window-dots">
              <i />
              <i />
              <i />
            </span>
            <span className="mono">
              TRIASE TRACE / INC-2026-0814 / RUN {String(run).padStart(2, "0")}
            </span>
          </div>
          <button onClick={replay} disabled={replaying}>
            <RotateCcw size={13} />
            {replaying ? "REPLAYING" : "REPLAY TRACE"}
          </button>
        </div>
        <div className="trace-summary">
          <span>
            <i className="live-dot" /> SIMULATION COMPLETE
          </span>
          <span>06 TOOL CALLS</span>
          <span>2.22s TOTAL</span>
          <span>0 EXTERNAL ACTIONS</span>
        </div>
        <div className="trace-list">
          {traces.map((trace, index) => (
            <motion.article
              className={`trace-row ${expanded === index ? "expanded" : ""}`}
              key={trace.tool}
              layout={!reduceMotion}
              transition={{ type: "spring", stiffness: 280, damping: 27 }}
            >
              <button
                className="trace-row-toggle"
                onClick={() => setExpanded(expanded === index ? null : index)}
                aria-expanded={expanded === index}
              >
                <span className="trace-index">{String(index + 1).padStart(2, "0")}</span>
                <span className="trace-check" aria-hidden="true">
                  <Check size={10} />
                </span>
                <span className="trace-title">{trace.title}</span>
                <code>{trace.tool}</code>
                <span className="trace-duration">{trace.duration}</span>
                <span className={`trace-state ${trace.status === "REVIEW" ? "review" : ""}`}>
                  {trace.status}
                </span>
                <ChevronDown size={14} className="trace-chevron" />
              </button>
              <AnimatePresence initial={false}>
                {expanded === index && (
                  <motion.div
                    className="trace-detail"
                    initial={reduceMotion ? false : { height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={reduceMotion ? undefined : { height: 0, opacity: 0 }}
                    transition={{ duration: 0.2, ease: "easeOut" }}
                  >
                    <div>
                      <span>INPUT ARGUMENTS</span>
                      <code>{trace.input}</code>
                    </div>
                    <div>
                      <span>OUTPUT SUMMARY</span>
                      <p>{trace.output}</p>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.article>
          ))}
        </div>
        <div className="trace-console-foot">
          <span>SIMULATED EXECUTION · LOCAL DATA ONLY</span>
          <span>
            EXTERNAL ACTIONS <b>LOCKED</b>
          </span>
        </div>
      </div>
    </section>
  );
}
