"use client";

import { roleLabel } from "@/lib/auth";
import { useState, type Ref } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowUpRight, Check, Copy, X } from "lucide-react";
import { formatTimestamp } from "@/lib/incident-ui";
import { eventLabel, eventSeverity, type AuditEvent } from "./audit-event";

function MetadataFields({ value }: { value: object }) {
  return (
    <ul className="ledger-json-fields" role="list">
      {Object.entries(value).map(([key, item]) => (
        <li key={key}>
          {typeof item === "object" && item !== null ? (
            <details>
              <summary>
                <code>{key}</code>{" "}
                <span>
                  {Array.isArray(item) ? "Array" : "Object"} · {Object.keys(item).length}
                </span>
              </summary>
              <MetadataFields value={item} />
            </details>
          ) : (
            <div className="ledger-json-value">
              <code>{key}</code>
              <code>{JSON.stringify(item) ?? String(item)}</code>
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}

export function EventInspector({
  event,
  onClose,
  titleRef,
}: {
  event: AuditEvent;
  onClose: () => void;
  titleRef: Ref<HTMLHeadingElement>;
}) {
  const [feedback, setFeedback] = useState<"idle" | "copied" | "error">("idle");
  const metadata = event.metadata;
  const hasMetadata =
    metadata !== null &&
    metadata !== undefined &&
    (typeof metadata !== "object" || Object.keys(metadata).length > 0);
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
    <aside
      className="ledger-inspector"
      id="audit-event-inspector"
      aria-labelledby="audit-event-title"
    >
      <div className="ledger-inspector-nav">
        <button className="ledger-button ledger-back" onClick={onClose} type="button">
          <ArrowLeft size={15} aria-hidden="true" /> Kembali ke riwayat
        </button>
        <span className="ledger-label">Detail aktivitas</span>
        <button
          className="ledger-button ledger-close"
          onClick={onClose}
          aria-label="Tutup detail aktivitas"
          type="button"
        >
          <X size={17} aria-hidden="true" />
        </button>
      </div>
      <header className="ledger-inspector-section">
        <h2 id="audit-event-title" tabIndex={-1} ref={titleRef}>
          {eventLabel(event.action)}
        </h2>
        <code className="ledger-action-code">{event.action}</code>
        <dl className="ledger-facts">
          <div>
            <dt>Dicatat</dt>
            <dd>
              <time dateTime={new Date(event.createdAt).toJSON() ?? undefined}>
                {formatTimestamp(event.createdAt)}
              </time>
            </dd>
          </div>
          <div>
            <dt>ID aktivitas</dt>
            <dd>
              <code>{event.id}</code>
            </dd>
          </div>
        </dl>
      </header>
      <section className="ledger-inspector-section">
        <h3 className="ledger-label">Pengguna</h3>
        <strong>
          {event.actorName ?? event.actorEmail ?? event.actorId ?? "Pengguna tidak diketahui"}
        </strong>
        <p>{event.actorRole ? roleLabel(event.actorRole) : "Peran tidak diketahui"}</p>
        {event.actorId && (
          <p>
            <code>{event.actorId}</code>
          </p>
        )}
      </section>
      <section className="ledger-inspector-section">
        <h3 className="ledger-label">Informasi terkait</h3>
        {event.incidentId ? (
          <Link className="ledger-reference" href={`/incidents/${event.incidentId}`}>
            {event.incidentCode ?? "Buka insiden terkait"}{" "}
            <ArrowUpRight size={14} aria-hidden="true" />
          </Link>
        ) : (
          <p>Tidak ada insiden terkait.</p>
        )}
        {severity && <p>Tingkat keparahan · {severity}</p>}
      </section>
      <section className="ledger-inspector-section ledger-metadata">
        <div className="ledger-metadata-heading">
          <h3 className="ledger-label">Metadata</h3>
          {hasMetadata && (
            <button className="ledger-button" type="button" onClick={copyMetadata}>
              {feedback === "copied" ? (
                <Check size={14} aria-hidden="true" />
              ) : (
                <Copy size={14} aria-hidden="true" />
              )}
              {feedback === "copied" ? "Metadata disalin" : "Salin metadata"}
            </button>
          )}
        </div>
        <p role="status" className={feedback === "error" ? "ledger-copy-error" : "sr-only"}>
          {feedback === "copied"
            ? "Metadata berhasil disalin."
            : feedback === "error"
              ? "Gagal menyalin metadata. Buka JSON lengkap untuk menyalinnya secara manual."
              : ""}
        </p>
        {hasMetadata ? (
          <>
            {typeof metadata === "object" && metadata !== null && (
              <MetadataFields value={metadata} />
            )}
            <details
              className="ledger-raw-json"
              open={typeof metadata !== "object" ? true : undefined}
            >
              <summary>JSON lengkap</summary>
              <pre tabIndex={0}>
                <code>{raw}</code>
              </pre>
            </details>
          </>
        ) : (
          <p>Belum ada metadata.</p>
        )}
      </section>
    </aside>
  );
}
