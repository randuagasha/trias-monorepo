"use client";

import { useRef, useState, type CSSProperties } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { ArrowRight, Check, CircleDot, Fingerprint, GitBranch, Search, ShieldCheck, Wrench } from "lucide-react";

gsap.registerPlugin(ScrollTrigger);

const stages = [
  { name: "DETECT", key: "01", icon: CircleDot, title: "Signal found.", text: "An anomaly becomes an incident. Impact, severity, and scope emerge from the signal.", output: "P1 / CHECKOUT_FAILURE", detail: "p95 latency +312% · 42 failed requests" },
  { name: "INVESTIGATE", key: "02", icon: Search, title: "Evidence gathered.", text: "Logs, traces, and deployment history join a single timeline with shared context.", output: "6 SOURCES CORRELATED", detail: "trace_id tr_8f0a2c · deploy dpl_771" },
  { name: "DIAGNOSE", key: "03", icon: Fingerprint, title: "Cause connected.", text: "The investigation follows the failure across service boundaries to the change that triggered it.", output: "CONNECTION POOL EXHAUSTION", detail: "Worker concurrency increased 3×; pool stayed at 12." },
  { name: "REMEDIATE", key: "04", icon: Wrench, title: "A fix prepared.", text: "A proposed patch and communication drafts are assembled for Tech Lead review.", output: "PATCH DRAFT READY", detail: "Pool limit 12 → 24 · no code changed" },
  { name: "APPROVE", key: "05", icon: ShieldCheck, title: "A human decides.", text: "A Tech Lead reviews the evidence and chooses whether a proposed external action can proceed.", output: "AWAITING TECH LEAD", detail: "No action executes without explicit approval." },
];

export function InvestigationSection() {
  const sequenceRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const reduceMotion = useReducedMotion();
  const current = stages[active];

  useGSAP(() => {
    if (reduceMotion) return;
    const media = gsap.matchMedia();
    media.add("(min-width: 900px)", () => {
      const trigger = ScrollTrigger.create({
        trigger: sequenceRef.current,
        start: "top top+=76",
        end: "+=1200",
        pin: sequenceRef.current,
        scrub: .55,
        onUpdate: (self) => {
          const index = Math.min(stages.length - 1, Math.floor(self.progress * stages.length));
          setActive((previous) => previous === index ? previous : index);
        },
      });
      gsap.to(".sequence-progress", { scaleY: 1, ease: "none", scrollTrigger: trigger });
      return () => trigger.kill();
    });
    return () => media.revert();
  }, { scope: sequenceRef, dependencies: [reduceMotion] });

  const nextStage = () => setActive((index) => (index + 1) % stages.length);

  return (
    <section className="sequence-section" id="sequence">
      <div className="section-index"><span>02</span><i /><span>THE INVESTIGATION SEQUENCE</span></div>
      <div className="sequence-heading"><div><p className="eyebrow">EVIDENCE, IN ORDER.</p><h2>FROM SIGNAL<br /><span>TO ROOT CAUSE.</span></h2></div><p>Five movements. One accountable investigation. Scroll through the sequence or select a stage to inspect its output.</p></div>
      <div className="sequence-layout" ref={sequenceRef}>
        <div className="sequence-rail"><div className="sequence-rail-label"><span>INVESTIGATION PATH</span><span>TR.001</span></div><div className="sequence-track"><div className="sequence-progress" style={{ "--sequence-progress": active / (stages.length - 1) } as CSSProperties} />{stages.map((stage, index) => { const Icon = stage.icon; return <button className={`sequence-stop ${active === index ? "active" : ""} ${index < active ? "passed" : ""}`} key={stage.key} onClick={() => setActive(index)} aria-current={active === index ? "step" : undefined}><span className="sequence-stop-number">{stage.key}</span><span className="sequence-stop-icon"><Icon size={17} strokeWidth={1.5} /></span><span className="sequence-stop-name">{stage.name}</span>{index < active && <Check className="sequence-stop-check" size={13} />}</button>; })}</div><div className="sequence-rail-foot"><span>DETECTION</span><span>HUMAN AUTHORITY</span></div></div>
        <div className="sequence-readout" aria-live="polite"><AnimatePresence mode="wait"><motion.div className="sequence-stage-content" key={current.key} initial={reduceMotion ? false : { clipPath: "inset(0 0 0 18%)", opacity: .5 }} animate={{ clipPath: "inset(0 0 0 0)", opacity: 1 }} exit={reduceMotion ? undefined : { clipPath: "inset(0 18% 0 0)", opacity: .5 }} transition={{ duration: .32, ease: [.22,.7,.2,1] }}><div className="sequence-readout-top"><span>STAGE / {current.key}</span><span>TRIASE INVESTIGATION CORE</span></div><div className="sequence-readout-body"><div className="sequence-watermark">{current.key}</div><span className="sequence-marker"><current.icon size={20} strokeWidth={1.4} /></span><h3>{current.title}</h3><p>{current.text}</p><div className="sequence-output"><span className="eyebrow">SIMULATED OUTPUT</span><strong>{current.output}</strong><span>{current.detail}</span></div></div><div className="sequence-readout-bottom"><span><i className="live-dot" /> LOCAL DEMO STATE</span><button onClick={nextStage}>NEXT STAGE <ArrowRight size={14} /></button></div></motion.div></AnimatePresence></div>
      </div>
      <div className="sequence-foot"><GitBranch size={14} /><span>Every conclusion carries its evidence. Every external action waits for a human.</span><span className="mono">5 / 5 STAGES</span></div>
    </section>
  );
}
