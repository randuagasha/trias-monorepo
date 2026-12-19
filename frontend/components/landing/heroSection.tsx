import Link from "next/link";
import { Activity, ArrowDown, ArrowUpRight, Radio } from "lucide-react";
import { IncidentCore } from "@/components/landing/incidentCore";
import styles from "./hero-entrance.module.css";

export function HeroSection() {
  return (
    <section className={`hero ${styles.heroEntrance}`} id="product" data-hero-entrance="pending">
      <div className="hero-grid" aria-hidden="true" />
      <div className="hero-layout">
        <div className="hero-copy-column">
          <div className="hero-title-mask"><h1><span className="hero-title-line">PRODUCTION</span><span className="hero-title-line">BREAKS</span><span className="hero-title-line hero-title-outline">TRIASE FINDS</span><span className="hero-title-line hero-title-outline">WHY</span></h1></div>
          <p className="hero-copy">An AI-powered incident investigation system that turns production failures into actionable evidence—with human approval at every critical decision.</p>
          <div className="hero-actions"><Link className="button-primary" href="/login">Enter the system <ArrowUpRight size={15} /></Link><a className="button-text" href="#sequence">Explore the process <ArrowDown size={14} /></a></div>
          <div className="hero-telemetry"><div><span><Activity size={12} /> DETECTION SIGNAL</span><strong>LATENCY +312%</strong></div><div><span><Radio size={12} /> ACTIVE INCIDENT</span><strong>TR-0814-CHK <i>P1</i></strong></div><div><span>SYSTEM</span><strong className="healthy-state"><i /> INVESTIGATING</strong></div></div>
        </div>
        <IncidentCore />
      </div>
      <div className="hero-bottomline"><span>PRODUCTION BREAKS. CONTEXT SHOULDN&apos;T.</span><span>HUMAN APPROVAL REQUIRED <i>●</i></span></div>
    </section>
  );
}
