"use client";

import { useRef, useState } from "react";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { Activity, AlertTriangle, Boxes, Database, Globe2, Server } from "lucide-react";

gsap.registerPlugin(ScrollTrigger);

const services = [
  { id: "edge", name: "EDGE GATEWAY", icon: Globe2, state: "NOMINAL", x: 8, y: 40 },
  { id: "checkout", name: "CHECKOUT API", icon: Server, state: "HTTP 500", x: 33, y: 27 },
  { id: "payments", name: "PAYMENTS WORKER", icon: Boxes, state: "CASCADING", x: 58, y: 48 },
  { id: "database", name: "DB PRIMARY", icon: Database, state: "POOL FULL", x: 85, y: 24 },
  { id: "clients", name: "CLIENTS", icon: Activity, state: "42 FAILED", x: 75, y: 79 },
];

const paths = [
  "M123 158 L355 106 L605 190 L855 96",
  "M605 190 L800 316",
  "M123 158 L735 316",
];

export function ProblemSection() {
  const sectionRef = useRef<HTMLElement>(null);
  const [selected, setSelected] = useState("checkout");
  const active = services.find((service) => service.id === selected) ?? services[1];

  useGSAP(() => {
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduceMotion) return;
    gsap.to(".failure-path", {
      strokeDashoffset: 0,
      stagger: .16,
      ease: "none",
      scrollTrigger: { trigger: sectionRef.current, start: "top 68%", end: "bottom 60%", scrub: .7 },
    });
    gsap.fromTo(".failure-impact", { scale: .6, opacity: 0 }, {
      scale: 1,
      opacity: 1,
      ease: "back.out(2)",
      scrollTrigger: { trigger: sectionRef.current, start: "top 52%", toggleActions: "play none none reverse" },
    });
  }, { scope: sectionRef });

  return (
    <section className="failure-section" id="failure" ref={sectionRef}>
      <div className="section-index"><span>01</span><i /><span>FAILURE PROPAGATION / 14:32:11 UTC</span></div>
      <div className="failure-heading"><p className="eyebrow">THE FIRST ERROR IS NEVER THE WHOLE STORY.</p><h2>ONE FAILURE.<br /><em>A THOUSAND<br />QUESTIONS.</em></h2><div className="failure-callout"><AlertTriangle size={17} /><strong>42 REQUESTS FAILED</strong><span>IN 4.8 SECONDS</span></div></div>
      <div className="system-map">
        <div className="map-header"><span>PAYMENTS / DEPENDENCY GRAPH</span><span>5 NODES <i>·</i> 3 IMPACTED</span></div>
        <div className="map-canvas">
          <div className="service-map-area">
            <svg className="failure-wires" viewBox="0 0 980 360" preserveAspectRatio="none" aria-hidden="true">
              <defs><marker id="arrow-warn" markerWidth="8" markerHeight="8" refX="5" refY="3" orient="auto"><path d="M0 0L6 3L0 6" fill="none" stroke="var(--color-signal)" strokeWidth="1" /></marker></defs>
              {paths.map((path, index) => <path className={`failure-path failure-path-${index}`} key={path} d={path} markerEnd="url(#arrow-warn)" pathLength="1" />)}
              <path className="failure-break" d="M463 121l7 7-8 7 8 7" />
            </svg>
            <div className="service-nodes">
              {services.map((service) => {
                const Icon = service.icon;
                const impacted = service.state !== "NOMINAL";
                return <button className={`service-node ${impacted ? "impacted" : ""} ${selected === service.id ? "selected" : ""}`} key={service.id} style={{ left: `${service.x}%`, top: `${service.y}%` }} onClick={() => setSelected(service.id)} aria-pressed={selected === service.id}><span className="service-node-icon"><Icon size={17} strokeWidth={1.5} /></span><strong>{service.name}</strong><span className="node-state"><i />{service.state}</span></button>;
              })}
            </div>
            <div className="failure-impact"><span>HTTP</span><strong>500</strong><small>UPSTREAM TIMEOUT</small></div>
          </div>
          <div className="map-readout"><span className="mono">SELECTED NODE</span><strong>{active.name}</strong><span className={active.state === "NOMINAL" ? "node-good" : "node-bad"}>{active.state}</span><p>{active.id === "database" ? "Connection pool saturated at 12 / 12; requests queue and expire." : active.id === "checkout" ? "Checkout API returns upstream timeouts as worker connections are exhausted." : active.id === "clients" ? "42 customer requests failed while the dependency chain stalled." : active.id === "payments" ? "Payment workers retry against a saturated database pool." : "Edge gateway forwards requests; failures begin downstream."}</p></div>
          <div className="map-scale"><span>REQUEST FLOW</span><i /><span>IMPACT PROPAGATION</span></div>
        </div>
      </div>
      <div className="failure-foot"><span>ONE DEPLOY. WORKER CONCURRENCY +3×.</span><span>THE CAUSE IS TWO SERVICES AWAY <b>↓</b></span></div>
    </section>
  );
}
