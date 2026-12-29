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
    name: "DETEKSI",
    key: "01",
    icon: CircleDot,
    title: "Gangguan terdeteksi.",
    text: "TRIASE mencatat insiden, tingkat keparahan, dan layanan yang terdampak.",
    output: "P1 / CHECKOUT_FAILURE",
    detail: "Latensi p95 naik 312% · 42 permintaan gagal",
  },
  {
    name: "SELIDIKI",
    key: "02",
    icon: Search,
    title: "Bukti terkumpul.",
    text: "TRIASE menyusun log, jejak permintaan, dan riwayat deploy dalam satu kronologi.",
    output: "6 SUMBER BUKTI",
    detail: "trace_id tr_8f0a2c · deploy dpl_771",
  },
  {
    name: "DIAGNOSIS",
    key: "03",
    icon: Fingerprint,
    title: "Penyebab ditemukan.",
    text: "AI menelusuri layanan yang terdampak hingga menemukan perubahan yang memicu gangguan.",
    output: "KONEKSI DATABASE PENUH",
    detail: "Tugas paralel naik 3 kali lipat. Batas koneksi tetap 12.",
  },
  {
    name: "USULKAN",
    key: "04",
    icon: Wrench,
    title: "Draf perbaikan siap.",
    text: "AI menyiapkan usulan perubahan kode dan draf pesan pelanggan untuk ditinjau Tech Lead.",
    output: "DRAF SIAP",
    detail: "Batas koneksi 12 → 24 · Menunggu persetujuan",
  },
  {
    name: "SETUJUI",
    key: "05",
    icon: ShieldCheck,
    title: "Tech Lead memutuskan.",
    text: "Tech Lead meninjau bukti dan memilih tindakan yang boleh dijalankan.",
    output: "MENUNGGU TECH LEAD",
    detail: "Tindakan hanya berjalan setelah disetujui.",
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
            <p className="eyebrow">LIMA TAHAP INVESTIGASI</p>
            <h2>
              DARI GEJALA
              <br />
              <span>KE PENYEBAB.</span>
            </h2>
          </div>
          <p>
            Gulir atau pilih salah satu tahap untuk melihat hasilnya.
          </p>
        </div>
        <div className="sequence-layout">
          <div className="sequence-rail">
            <div className="sequence-rail-label">
              <span>ALUR INVESTIGASI</span>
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
              <span>DETEKSI</span>
              <span>PERSETUJUAN</span>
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
                <span>TAHAP / {current.key}</span>
                <span>INVESTIGASI TRIASE</span>
              </div>
              <div className="sequence-readout-body">
                <div className="sequence-watermark">{current.key}</div>
                <span className="sequence-marker">
                  <current.icon size={20} strokeWidth={1.4} />
                </span>
                <h3>{current.title}</h3>
                <p>{current.text}</p>
                <div className="sequence-output">
                  <span className="eyebrow">HASIL SIMULASI</span>
                  <strong>{current.output}</strong>
                  <span>{current.detail}</span>
                </div>
              </div>
              <div className="sequence-readout-bottom">
                <span>
                  <i className="live-dot" /> SIMULASI LOKAL
                </span>
                <button onClick={nextStage}>
                  LANJUT <ArrowRight size={14} />
                </button>
              </div>
            </motion.div>
          </div>
        </div>
      </div>
      <div className="sequence-foot">
        <GitBranch size={14} />
        <span>
          Periksa bukti di setiap tahap sebelum menyetujui tindakan.
        </span>
        <span className="mono">5 TAHAP</span>
      </div>
    </section>
  );
}
