"use client";

import { useReducedMotionPreference } from "@/lib/use-reduced-motion-preference";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, Check, Circle, RotateCcw, ShieldCheck, X } from "lucide-react";

const actions = [
  {
    id: "pr",
    kind: "PERBAIKAN KODE",
    title: "Siapkan GitHub Issue dan Draft PR",
    detail: "Batas koneksi 12 → 24 · Draf",
  },
  {
    id: "status",
    kind: "INFORMASI PELANGGAN",
    title: "Perbarui status publik",
    detail: "Menunggu tinjauan",
  },
  {
    id: "email",
    kind: "INFORMASI PELANGGAN",
    title: "Siapkan email pelanggan",
    detail: "42 akun terdampak · Belum dikirim",
  },
];

type ApprovalState = "waiting" | "approved" | "executing" | "complete" | "rejected";

export function ApprovalSection() {
  const reduceMotion = useReducedMotionPreference();
  const [selected, setSelected] = useState("pr");
  const [status, setStatus] = useState<ApprovalState>("waiting");
  const action = actions.find((item) => item.id === selected) ?? actions[0];

  useEffect(() => {
    if (status !== "approved" && status !== "executing") return;
    const timer =
      status === "approved"
        ? window.setTimeout(() => setStatus("executing"), 620)
        : window.setTimeout(() => setStatus("complete"), 1250);
    return () => window.clearTimeout(timer);
  }, [status]);

  const isWaiting = status === "waiting";
  const isRejected = status === "rejected";
  const isTerminal = status === "complete" || isRejected;
  const statusMessage = {
    waiting: "",
    approved: "Keputusan Tech Lead dicatat.",
    executing: `Simulasi · ${action.title}.`,
    complete: "Simulasi selesai.",
    rejected: "Tech Lead menolak tindakan ini.",
  }[status];

  return (
    <section className="approval-section" id="approval">
      <div className="section-index"></div>
      <div className="approval-heading">
        <p className="eyebrow">PERSETUJUAN TECH LEAD</p>
        <h2 data-scroll-reveal="rise">
          AI MENGUSULKAN.
          <br />
          <span>TIM MEMUTUSKAN.</span>
        </h2>
        <div className="approval-warning">
          <ShieldCheck size={17} />
          <span>
            TINDAKAN MENUNGGU
            <br />
            <strong>PERSETUJUAN TECH LEAD.</strong>
          </span>
        </div>
      </div>
      <div className="approval-workspace">
        <div className="approval-topline">
          <span>
            <i className="live-dot" /> PERLU KEPUTUSAN
          </span>
          <span className="mono">TR-0814-CHK / TINJAUAN</span>
        </div>
        <div className="approval-connectors" aria-hidden="true">
          <span />
          <span />
        </div>
        <div className="approval-columns">
          <section className="evidence-pane">
            <div className="pane-title">
              <span>01 / BUKTI</span>
              <span>4 SUMBER</span>
            </div>
            <div className="approval-evidence">
              <article>
                <span>STACK TRACE</span>
                <strong>Pool.acquire()</strong>
                <code>checkout.ts:184</code>
              </article>
              <article>
                <span>DEPLOY</span>
                <strong>Tugas paralel ×3</strong>
                <code>dpl_771 · 14:29:52 UTC</code>
              </article>
              <article>
                <span>LOG LAYANAN</span>
                <strong>18 kejadian terkait</strong>
                <code>pool_wait_timeout</code>
              </article>
              <article>
                <span>DAMPAK</span>
                <strong>42 permintaan gagal</strong>
                <code>P1 · checkout_api</code>
              </article>
            </div>
            <a href="#trace">
              LIHAT LANGKAH AI <ArrowRight size={12} />
            </a>
          </section>
          <section className="action-pane">
            <div className="pane-title">
              <span>02 / USULAN</span>
              <span>KEYAKINAN AI 96,4%</span>
            </div>
            <div className="action-cause">
              <span>DUGAAN PENYEBAB</span>
              <p>Setelah deploy, tugas yang berjalan bersamaan memakai seluruh koneksi database.</p>
              <div className="code-diff">
                <del>poolLimit: 12</del>
                <strong>poolLimit: 24</strong>
              </div>
            </div>
            <div className="approval-action-list">
              {actions.map((item) => (
                <motion.button
                  className={`approval-action ${selected === item.id ? "selected" : ""}`}
                  key={item.id}
                  onClick={() => setSelected(item.id)}
                  disabled={!isWaiting}
                  whileTap={reduceMotion ? undefined : { scale: 0.985 }}
                  aria-pressed={selected === item.id}
                >
                  <span className="approval-radio">{selected === item.id && <i />}</span>
                  <span>
                    <small>{item.kind}</small>
                    <strong>{item.title}</strong>
                    <em>{item.detail}</em>
                  </span>
                  <span className="action-check">
                    {selected === item.id ? "DIPILIH" : "PILIH"}
                  </span>
                </motion.button>
              ))}
            </div>
            <div className="approval-submit flex-wrap">
              <span>
                <Circle size={12} /> KEPUTUSAN TECH LEAD
              </span>
              <div className="flex flex-wrap gap-2">
                {isWaiting && (
                  <>
                    <button
                      type="button"
                      className="approve-button"
                      onClick={() => setStatus("approved")}
                    >
                      SETUJUI SIMULASI <ArrowRight size={13} />
                    </button>
                    <button
                      type="button"
                      className="approve-button approve-button-secondary"
                      onClick={() => setStatus("rejected")}
                    >
                      <X size={13} /> TOLAK
                    </button>
                  </>
                )}
                {isTerminal && (
                  <button
                    type="button"
                    className="approve-button approve-button-secondary"
                    onClick={() => setStatus("waiting")}
                  >
                    <RotateCcw size={13} /> ULANGI
                  </button>
                )}
              </div>
            </div>
            <AnimatePresence>
              {!isWaiting && (
                <motion.div
                  className={`execution-state ${status}`}
                  role="status"
                  initial={reduceMotion ? false : { clipPath: "inset(0 100% 0 0)" }}
                  animate={{ clipPath: "inset(0 0% 0 0)" }}
                  exit={reduceMotion ? undefined : { clipPath: "inset(0 0 0 100%)" }}
                  transition={{ duration: reduceMotion ? 0 : 0.38 }}
                >
                  <span>
                    {isRejected ? (
                      <X size={13} />
                    ) : status === "complete" ? (
                      <Check size={13} />
                    ) : (
                      <i className="execution-spinner" />
                    )}
                  </span>
                  <p>
                    <strong>{statusMessage}</strong>
                    <br />
                    {isRejected
                      ? "Tindakan dibatalkan. Tim akan menyelidiki insiden ini kembali."
                      : "Simulasi ini hanya memakai data lokal."}
                  </p>
                </motion.div>
              )}
            </AnimatePresence>
          </section>
          <section className="comms-pane">
            <div className="pane-title">
              <span>03 / PELANGGAN</span>
              <span>DRAF</span>
            </div>
            <div className="status-draft">
              <div>
                <span>STATUS PUBLIK</span>
                <b>BELUM TERBIT</b>
              </div>
              <strong>Gangguan saat checkout</strong>
              <p>
                Kami mendeteksi peningkatan jumlah transaksi yang gagal saat checkout dan sedang meninjau perbaikannya.
              </p>
            </div>
            <div className="email-draft">
              <div>
                <span>EMAIL PELANGGAN</span>
                <b>BELUM DIKIRIM</b>
              </div>
              <strong>Informasi terbaru tentang checkout</strong>
              <p>Draf siap. Penerima belum dipilih.</p>
            </div>
            <div className="approval-authority">
              <ShieldCheck size={21} />
              <span>
                KEPUTUSAN AKHIR OLEH<strong>TECH LEAD</strong>
              </span>
            </div>
          </section>
        </div>
        <div className="approval-bottomline">
          <span>SIMULASI PERSETUJUAN</span>
          <span>
            GITHUB · STATUS PUBLIK · EMAIL <b>TIDAK TERHUBUNG</b>
          </span>
        </div>
      </div>
    </section>
  );
}
