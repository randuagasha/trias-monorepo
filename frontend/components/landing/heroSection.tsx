"use client";

import { demoMode } from "@/lib/mode";
import { useRef } from "react";
import Link from "next/link";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import { Activity, ArrowDown, ArrowUpRight, Radio } from "lucide-react";
import { IncidentCore } from "@/components/landing/incidentCore";

export function HeroSection() {
  const heroRef = useRef<HTMLElement>(null);

  useGSAP(
    () => {
      const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (reduceMotion) return;
      const entrance = gsap.timeline({ defaults: { ease: "power2.out" } });
      entrance
        .fromTo(".hero-grid", { opacity: 0 }, { opacity: 0.12, duration: 0.68 })
        .fromTo(
          ".hero-title-line",
          { clipPath: "inset(0 0 100% 0)", y: 12 },
          { clipPath: "inset(0 0 0% 0)", y: 0, duration: 0.84, stagger: 0.12 },
          "-=.34",
        )
        .fromTo(
          ".hero-copy, .hero-actions",
          { opacity: 0, y: 9 },
          { opacity: 1, y: 0, duration: 0.46, stagger: 0.10 },
          "-=.40",
        )
        .fromTo(
          ".hero-telemetry",
          { scaleX: 0.96, opacity: 0 },
          { scaleX: 1, opacity: 1, transformOrigin: "left", duration: 0.46 },
          "-=.28",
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
              <span className="hero-title-line">LAYANAN</span>
              <span className="hero-title-line">TERGANGGU?</span>
              <span className="hero-title-line hero-title-outline">TEMUKAN</span>
              <span className="hero-title-line hero-title-outline">SEBABNYA.</span>
            </h1>
          </div>
          <p className="hero-copy">
            Selidiki insiden dengan bantuan AI. Cek bukti dan usulan perbaikannya sebelum tim mengambil tindakan.
          </p>
          <div className="hero-actions">
            <Link className="button-primary" href="/login">
              Masuk <ArrowUpRight size={15} />
            </Link>
            <a className="button-text" href="#sequence">
              Lihat cara kerja <ArrowDown size={14} />
            </a>
          </div>
          {demoMode ? <div className="hero-telemetry">
            <div>
              <span>
                <Activity size={12} /> SINYAL AWAL
              </span>
              <strong>LATENSI +312%</strong>
            </div>
            <div>
              <span>
                <Radio size={12} /> INSIDEN AKTIF
              </span>
              <strong>
                TR-0814-CHK <i>P1</i>
              </strong>
            </div>
            <div>
              <span>STATUS</span>
              <strong className="healthy-state">
                <i /> DISELIDIKI
              </strong>
            </div>
          </div> : (
            <div className="hero-telemetry">
              <div><span><Activity size={12} /> ILUSTRASI</span><strong>Alur insiden</strong></div>
              <div><span><Radio size={12} /> SUMBER</span><strong>Webhook</strong></div>
              <div><span>PERSETUJUAN</span><strong>Tech Lead</strong></div>
            </div>
          )}
        </div>
        <IncidentCore />
      </div>
      <div className="hero-bottomline">
        <span>SETIAP LANGKAH TERCATAT</span>
        <span>
          PERLU PERSETUJUAN TECH LEAD <i>●</i>
        </span>
      </div>
    </section>
  );
}
