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
    title: "Ambil log aplikasi",
    duration: "0.42s",
    status: "COMPLETE",
    input: 'service="payments-api" level>=error since="14:30"',
    output: "Ada 18 kejadian terkait. Sebanyak 12 di antaranya menunjukkan waktu tunggu koneksi habis.",
  },
  {
    tool: "deploy.history",
    title: "Periksa riwayat deploy",
    duration: "0.31s",
    status: "COMPLETE",
    input: 'service="payments-api" window="2h"',
    output: "Deploy dpl_771 menaikkan jumlah tugas paralel dari 4 menjadi 12 pada 14.29.52 UTC.",
  },
  {
    tool: "trace.inspect",
    title: "Analisis stack trace",
    duration: "0.18s",
    status: "COMPLETE",
    input: 'trace_id="tr_8f0a2c" include_spans=true',
    output: "Waktu tunggu Pool.acquire() habis di checkout.ts:184. Database utama masih normal.",
  },
  {
    tool: "incident.search",
    title: "Cari insiden serupa",
    duration: "0.29s",
    status: "COMPLETE",
    input: 'query="connection pool exhausted" service="payments-api"',
    output:
      "Dua insiden serupa terjadi setelah jumlah tugas paralel bertambah.",
  },
  {
    tool: "evidence.synthesis",
    title: "Cari penyebab utama",
    duration: "0.67s",
    status: "COMPLETE",
    input: "evidence=[log:18, trace:tr_8f0a2c, deploy:dpl_771]",
    output: "Sebanyak 12 tugas berjalan bersamaan dan memakai seluruh koneksi database. Tingkat keyakinan 96,4%.",
  },
  {
    tool: "remediation.draft",
    title: "Siapkan perbaikan",
    duration: "0.35s",
    status: "REVIEW",
    input: 'proposal="raise pool limit to 24" requires_approval=true',
    output: "Draf perbaikan siap ditinjau. Perubahan kode menunggu persetujuan Tech Lead.",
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
          <p className="eyebrow">SIMULASI INVESTIGASI</p>
          <h2>
            LIHAT CARA
            <br />
            <span>AI MENCARI</span>
            <br />
            PENYEBAB.
          </h2>
        </div>
        <p>
          Buka setiap langkah untuk melihat data yang diperiksa, waktu yang dibutuhkan, dan hasilnya. Simulasi ini menggunakan data contoh.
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
              TRIASE / INC-2026-0814 / SESI {String(run).padStart(2, "0")}
            </span>
          </div>
          <button onClick={replay} disabled={replaying}>
            <RotateCcw size={13} />
            {replaying ? "MENGULANG" : "ULANGI"}
          </button>
        </div>
        <div className="trace-summary">
          <span>
            <i className="live-dot" /> SIMULASI SELESAI
          </span>
          <span>6 LANGKAH</span>
          <span>TOTAL 2,22 DETIK</span>
          <span>0 TINDAKAN EKSTERNAL</span>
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
                  {trace.status === "REVIEW" ? "TINJAU" : "SELESAI"}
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
                      <span>DATA MASUKAN</span>
                      <code>{trace.input}</code>
                    </div>
                    <div>
                      <span>HASIL</span>
                      <p>{trace.output}</p>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.article>
          ))}
        </div>
        <div className="trace-console-foot">
          <span>SIMULASI · DATA LOKAL</span>
          <span>
            TINDAKAN EKSTERNAL <b>TERKUNCI</b>
          </span>
        </div>
      </div>
    </section>
  );
}
