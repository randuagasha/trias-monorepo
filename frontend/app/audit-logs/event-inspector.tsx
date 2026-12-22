"use client";

import { useState, type Ref } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowUpRight, Check, Copy, X } from "lucide-react";
import { formatTimestamp } from "@/lib/incident-ui";
import { actorLabel, eventLabel, eventSeverity, type AuditEvent } from "./audit-event";

function MetadataFields({ value }: { value: object }) {
  return (
    <ul className="ledger-json-fields" role="list">
      {Object.entries(value).map(([key, item]) => (
        <li key={key}>
          {typeof item === "object" && item !== null ? (
            <details>
              <summary><code>{key}</code> <span>{Array.isArray(item) ? "Array" : "Objek"} · {Object.keys(item).length}</span></summary>
              <MetadataFields value={item} />
            </details>
          ) : (
            <div className="ledger-json-value"><code>{key}</code><code>{JSON.stringify(item) ?? String(item)}</code></div>
          )}
        </li>
      ))}
    </ul>
  );
}

export function EventInspector({ event, onClose, titleRef }: {
  event: AuditEvent;
  onClose: () => void;
  titleRef: Ref<HTMLHeadingElement>;
}) {
  const [feedback, setFeedback] = useState<"idle" | "copied" | "error">("idle");
  const metadata = event.metadata;
  const hasMetadata = metadata !== null && metadata !== undefined
    && (typeof metadata !== "object" || Object.keys(metadata).length > 0);
  const raw = JSON.stringify(metadata, null, 2);
  const severity = eventSeverity(event);

  async function copyMetadata() {
    if (!raw) return;
    try {
      await navigator.clipboard.writeText(raw);
      setFeedback("copied");
    } catch {
      setFeedback("error");
    }
  }

  return (
    <aside className="ledger-inspector" id="audit-event-inspector" aria-labelledby="audit-event-title">
      <div className="ledger-inspector-nav">
        <button className="ledger-button ledger-back" onClick={onClose} type="button"><ArrowLeft size={15} aria-hidden="true" /> Kembali ke ledger</button>
        <span className="ledger-label">Detail aktivitas</span>
        <button className="ledger-button ledger-close" onClick={onClose} aria-label="Tutup detail aktivitas" type="button"><X size={17} aria-hidden="true" /></button>
      </div>
      <section className="ledger-inspector-section">
        <p className="ledger-label">01 / Identitas event</p>
        <h2 id="audit-event-title" tabIndex={-1} ref={titleRef}>{eventLabel(event.action)}</h2>
        <code className="ledger-action-code">{event.action}</code>
        <dl className="ledger-facts">
          <div><dt>Dicatat</dt><dd><time dateTime={new Date(event.createdAt).toJSON() ?? undefined}>{formatTimestamp(event.createdAt)}</time></dd></div>
          <div><dt>ID event</dt><dd><code>{event.id}</code></dd></div>
        </dl>
      </section>
      <section className="ledger-inspector-section">
        <p className="ledger-label">02 / Aktor</p>
        <strong>{actorLabel(event)}</strong>
        <p>{event.actorRole || "Peran tidak tercatat"}</p>
        {event.actorId && <p><code>{event.actorId}</code></p>}
      </section>
      <section className="ledger-inspector-section">
        <p className="ledger-label">03 / Konteks terkait</p>
        {event.incidentId ? (
          <Link className="ledger-reference" href={`/incidents/${event.incidentId}`}>
            {event.incidentCode ?? "Buka insiden terkait"} <ArrowUpRight size={14} aria-hidden="true" />
          </Link>
        ) : <p>Tanpa referensi insiden.</p>}
        {severity && <p>Keparahan tercatat · {severity}</p>}
      </section>
      <section className="ledger-inspector-section ledger-metadata">
        <div className="ledger-metadata-heading">
          <h3 className="ledger-label">04 / Metadata</h3>
          {hasMetadata && (
            <button className="ledger-button" type="button" onClick={copyMetadata}>
              {feedback === "copied" ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
              {feedback === "copied" ? "Metadata disalin" : "Salin metadata"}
            </button>
          )}
        </div>
        <p role="status" className={feedback === "error" ? "ledger-copy-error" : "sr-only"}>
          {feedback === "copied" ? "Payload metadata disalin." : feedback === "error" ? "Tidak dapat menyalin. Buka JSON lengkap untuk menyalin secara manual." : ""}
        </p>
        {hasMetadata ? (
          <>
            {typeof metadata === "object" && metadata !== null && <MetadataFields value={metadata} />}
            <details className="ledger-raw-json" open={typeof metadata !== "object" ? true : undefined}>
              <summary>JSON lengkap</summary>
              <pre tabIndex={0}><code>{raw}</code></pre>
            </details>
          </>
        ) : <p>Tidak ada metadata tercatat.</p>}
      </section>
    </aside>
  );
}
