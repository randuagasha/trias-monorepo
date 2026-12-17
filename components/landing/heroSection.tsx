"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { Activity, ArrowDown, ArrowUpRight, Radio } from "lucide-react";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { IncidentCore } from "@/components/landing/incidentCore";

export function HeroSection() {
  const heroRef = useRef<HTMLElement>(null);
  const [activeStage, setActiveStage] = useState(0);

  useGSAP(() => {
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduceMotion) return;
    const entrance = gsap.timeline({ defaults: { ease: "power3.out" } });
    entrance
      .fromTo(".hero-grid", { opacity: 0 }, { opacity: .45, duration: .55 })
      .fromTo(".hero-kicker, .hero-index", { opacity: 0, x: -18 }, { opacity: 1, x: 0, duration: .38, stagger: .1 }, "-=.25")
      .fromTo(".hero-title-line", { clipPath: "inset(0 0 100% 0)", y: 14 }, { clipPath: "inset(0 0 0% 0)", y: 0, duration: .68, stagger: .1 }, "-=.12")
      .fromTo(".hero-copy, .hero-actions", { opacity: 0, y: 12 }, { opacity: 1, y: 0, duration: .35, stagger: .09 }, "-=.27")
      .fromTo(".hero-telemetry", { scaleX: 0 }, { scaleX: 1, transformOrigin: "left", duration: .35 }, "-=.1");
  }, { scope: heroRef });

  return (
    <section className="hero" id="product" ref={heroRef}>
      <div className="hero-grid" aria-hidden="true" />
      <header className="hero-utility"><span className="hero-kicker"><i className="live-dot" /> AI INCIDENT INVESTIGATION / RESPONSE</span><span className="hero-index">TR.001 <i>—</i> 13°45&apos;N 100°31&apos;E</span></header>
      <div className="hero-layout">
        <div className="hero-copy-column">
          <div className="hero-title-mask"><h1><span className="hero-title-line">PRODUCTION</span><span className="hero-title-line">BREAKS<span className="hero-dot">.</span></span><span className="hero-title-line hero-title-outline">TRIASE FINDS</span><span className="hero-title-line hero-title-outline">WHY<span className="hero-dot">.</span></span></h1></div>
          <p className="hero-copy">An AI-powered incident investigation system that turns production failures into actionable evidence—with human approval at every critical decision.</p>
          <div className="hero-actions"><Link className="button-primary" href="/login">Enter the system <ArrowUpRight size={15} /></Link><a className="button-text" href="#sequence">Explore the process <ArrowDown size={14} /></a></div>
          <div className="hero-telemetry"><div><span><Activity size={12} /> DETECTION SIGNAL</span><strong>LATENCY +312%</strong></div><div><span><Radio size={12} /> ACTIVE INCIDENT</span><strong>TR-0814-CHK <i>P1</i></strong></div><div><span>SYSTEM</span><strong className="healthy-state"><i /> INVESTIGATING</strong></div></div>
        </div>
        <IncidentCore activeStage={activeStage} onStageChange={setActiveStage} />
      </div>
      <div className="hero-bottomline"><span>PRODUCTION BREAKS. CONTEXT SHOULDN&apos;T.</span><span>HUMAN APPROVAL REQUIRED <i>●</i></span></div>
    </section>
  );
}
