"use client";

import { useReducedMotionPreference } from "@/lib/use-reduced-motion-preference";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, Check, Circle, RotateCcw, ShieldCheck, X } from "lucide-react";

const actions = [
  {
    id: "pr",
    kind: "TECHNICAL ACTION",
    title: "Prepare GitHub issue / draft PR",
    detail: "Raise pool limit 12 → 24 · Draft only",
  },
  {
    id: "status",
    kind: "CLIENT COMMUNICATION",
    title: "Update public Status Page",
    detail: "Incident update · Awaiting review",
  },
  {
    id: "email",
    kind: "CLIENT COMMUNICATION",
    title: "Prepare client email",
    detail: "42 affected accounts · Not sent",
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
        ? window.setTimeout(() => setStatus("executing"), 460)
        : window.setTimeout(() => setStatus("complete"), 1060);
    return () => window.clearTimeout(timer);
  }, [status]);

  const isWaiting = status === "waiting";
  const isRejected = status === "rejected";
  const isTerminal = status === "complete" || isRejected;
  const statusMessage = {
    waiting: "",
    approved: "Tech Lead decision recorded.",
    executing: `Simulating: ${action.title}.`,
    complete: "Simulation finished locally.",
    rejected: "Tech Lead rejected the action.",
  }[status];

  return (
    <section className="approval-section" id="approval">
      <div className="section-index"></div>
      <div className="approval-heading">
        <p className="eyebrow">RECOMMENDATIONS ARE NOT PERMISSIONS.</p>
        <h2 data-scroll-reveal="rise">
          AI INVESTIGATES.
          <br />
          <span>HUMANS DECIDE.</span>
        </h2>
        <div className="approval-warning">
          <ShieldCheck size={17} />
          <span>
            EXTERNAL ACTIONS STAY LOCKED
            <br />
            <strong>UNTIL A TECH LEAD APPROVES.</strong>
          </span>
        </div>
      </div>
      <div className="approval-workspace">
        <div className="approval-topline">
          <span>
            <i className="live-dot" /> DECISION REQUIRED
          </span>
          <span className="mono">TR-0814-CHK / ACTION GATE</span>
        </div>
        <div className="approval-connectors" aria-hidden="true">
          <span />
          <span />
        </div>
        <div className="approval-columns">
          <section className="evidence-pane">
            <div className="pane-title">
              <span>01 / EVIDENCE</span>
              <span>VERIFIED / 4 SOURCES</span>
            </div>
            <div className="approval-evidence">
              <article>
                <span>STACK TRACE</span>
                <strong>Pool.acquire()</strong>
                <code>checkout.ts:184</code>
              </article>
              <article>
                <span>DEPLOYMENT</span>
                <strong>Concurrency ×3</strong>
                <code>dpl_771 · 14:29:52 UTC</code>
              </article>
              <article>
                <span>SERVICE LOGS</span>
                <strong>18 events correlated</strong>
                <code>pool_wait_timeout</code>
              </article>
              <article>
                <span>IMPACT</span>
                <strong>42 failed requests</strong>
                <code>P1 · checkout_api</code>
              </article>
            </div>
            <a href="#trace">
              INSPECT AGENT TRACE <ArrowRight size={12} />
            </a>
          </section>
          <section className="action-pane">
            <div className="pane-title">
              <span>02 / PROPOSED ACTION</span>
              <span>AGENT CONFIDENCE 96.4%</span>
            </div>
            <div className="action-cause">
              <span>PROBABLE ROOT CAUSE</span>
              <p>Worker concurrency outgrew the database connection pool after deployment.</p>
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
                    {selected === item.id ? "SELECTED" : "CHOOSE"}
                  </span>
                </motion.button>
              ))}
            </div>
            <div className="approval-submit flex-wrap">
              <span>
                <Circle size={12} /> TECH LEAD CONTROL
              </span>
              <div className="flex flex-wrap gap-2">
                {isWaiting && (
                  <>
                    <button
                      type="button"
                      className="approve-button"
                      onClick={() => setStatus("approved")}
                    >
                      APPROVE SIMULATION <ArrowRight size={13} />
                    </button>
                    <button
                      type="button"
                      className="approve-button approve-button-secondary"
                      onClick={() => setStatus("rejected")}
                    >
                      <X size={13} /> REJECT
                    </button>
                  </>
                )}
                {isTerminal && (
                  <button
                    type="button"
                    className="approve-button approve-button-secondary"
                    onClick={() => setStatus("waiting")}
                  >
                    <RotateCcw size={13} /> REPLAY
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
                  transition={{ duration: reduceMotion ? 0 : 0.28 }}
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
                      ? "External actions were canceled. The incident returns to investigation."
                      : "No external service was contacted or changed."}
                  </p>
                </motion.div>
              )}
            </AnimatePresence>
          </section>
          <section className="comms-pane">
            <div className="pane-title">
              <span>03 / CLIENT COMMS</span>
              <span>DRAFT ONLY</span>
            </div>
            <div className="status-draft">
              <div>
                <span>PUBLIC STATUS PAGE</span>
                <b>NOT PUBLISHED</b>
              </div>
              <strong>Checkout requests affected</strong>
              <p>
                We&apos;ve identified elevated errors in checkout and are reviewing a proposed
                fix.
              </p>
            </div>
            <div className="email-draft">
              <div>
                <span>CLIENT EMAIL</span>
                <b>NOT SENT</b>
              </div>
              <strong>Service update: checkout</strong>
              <p>Draft prepared. No recipients selected. No message sent.</p>
            </div>
            <div className="approval-authority">
              <ShieldCheck size={21} />
              <span>
                FINAL AUTHORITY<strong>TECH LEAD</strong>
              </span>
              <i>ONLY</i>
            </div>
          </section>
        </div>
        <div className="approval-bottomline">
          <span>SIMULATED APPROVAL / LOCAL STATE ONLY</span>
          <span>
            GITHUB · STATUS PAGE · EMAIL <b>NOT CONNECTED</b>
          </span>
        </div>
      </div>
    </section>
  );
}
