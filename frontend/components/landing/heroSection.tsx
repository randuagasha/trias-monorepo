"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import { Activity, ArrowDown, ArrowUpRight, Radio } from "lucide-react";
import { IncidentCore } from "@/components/landing/incidentCore";
import styles from "./hero-entrance.module.css";

export function HeroSection() {
  const heroRef = useRef<HTMLElement>(null);
  const [activeStage, setActiveStage] = useState(0);

  useGSAP(
    () => {
      const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (reduceMotion) return;
      const entrance = gsap.timeline({ defaults: { ease: "power3.out" } });
      entrance
        .fromTo(".hero-grid", { opacity: 0 }, { opacity: 0.12, duration: 0.5 })
        .fromTo(
          ".hero-title-line",
          { clipPath: "inset(0 0 100% 0)", y: 12 },
          { clipPath: "inset(0 0 0% 0)", y: 0, duration: 0.62, stagger: 0.09 },
          "-=.18",
        )
        .fromTo(
          ".hero-copy, .hero-actions",
          { opacity: 0, y: 9 },
          { opacity: 1, y: 0, duration: 0.34, stagger: 0.08 },
          "-=.24",
        )
        .fromTo(
          ".hero-telemetry",
          { scaleX: 0.96, opacity: 0 },
          { scaleX: 1, opacity: 1, transformOrigin: "left", duration: 0.34 },
          "-=.12",
        );
    },
    { scope: heroRef },
  );

  return (
    <section className="hero" id="product" ref={heroRef}>
      <div className="hero-grid" aria-hidden="true" />
      <div className="hero-layout">
        <div className="hero-copy-column">
          <div className="hero-title-mask">
            <h1>
              <span className="hero-title-line">PRODUCTION</span>
              <span className="hero-title-line">BREAKS</span>
              <span className="hero-title-line hero-title-outline">TRIASE FINDS</span>
              <span className="hero-title-line hero-title-outline">WHY</span>
            </h1>
          </div>
          <p className="hero-copy">
            An AI-powered incident investigation system that turns production failures into
            actionable evidence—with human approval at every critical decision.
          </p>
          <div className="hero-actions">
            <Link className="button-primary" href="/login">
              Enter the system <ArrowUpRight size={15} />
            </Link>
            <a className="button-text" href="#sequence">
              Explore the process <ArrowDown size={14} />
            </a>
          </div>
          <div className="hero-telemetry">
            <div>
              <span>
                <Activity size={12} /> DETECTION SIGNAL
              </span>
              <strong>LATENCY +312%</strong>
            </div>
            <div>
              <span>
                <Radio size={12} /> ACTIVE INCIDENT
              </span>
              <strong>
                TR-0814-CHK <i>P1</i>
              </strong>
            </div>
            <div>
              <span>SYSTEM</span>
              <strong className="healthy-state">
                <i /> INVESTIGATING
              </strong>
            </div>
          </div>
        </div>
        <IncidentCore />
      </div>
      <div className="hero-bottomline">
        <span>PRODUCTION BREAKS. CONTEXT SHOULDN&apos;T.</span>
        <span>
          HUMAN APPROVAL REQUIRED <i>●</i>
        </span>
      </div>
    </section>
  );
}
