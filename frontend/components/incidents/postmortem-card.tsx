import { recoveryEvidence, reportNarrative } from "@/lib/ui-messages";
import { FileText } from "lucide-react";
import { formatTimestamp } from "@/lib/incident-ui";
import type { IncidentPostmortem } from "./types";

export function PostmortemCard({ postmortem }: { postmortem: IncidentPostmortem }) {
  const fields = [
    ["Ringkasan", reportNarrative(postmortem.summary)],
    ["Akar masalah", reportNarrative(postmortem.rootCause)],
    ["Dampak", reportNarrative(postmortem.impact)],
    ["Penanganan dan perbaikan", postmortem.mitigationAndFix],
    ["Bukti pemulihan", recoveryEvidence(postmortem.recoveryEvidence)],
    ["Catatan pencegahan", postmortem.preventionNotes],
  ];

  return (
    <section aria-labelledby="postmortem-heading" className="case-surface">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-charcoal)] pb-3">
        <h2 id="postmortem-heading" className="case-section-title flex items-center gap-2">
          <FileText size={16} aria-hidden="true" /> Laporan Insiden
        </h2>
        <span
          className={`border border-[var(--color-charcoal)] px-2 py-1 font-mono text-[10px] font-bold ${postmortem.slaOutcome === "BREACHED" ? "bg-[var(--color-dusty-rose)]" : "bg-[var(--color-sage)]"}`}
        >
          SLA {postmortem.slaOutcome === "MET" ? "terpenuhi" : "terlewat"}
        </span>
      </div>
      <p className="mt-3 text-xs text-[var(--color-muted-on-light)]">
        Dibuat {formatTimestamp(postmortem.generatedAt)}
      </p>
      <dl className="mt-3 grid min-w-0 gap-3">
        {fields.map(([label, value]) => (
          <div
            key={label}
            className="min-w-0 border-b border-[var(--color-charcoal)]/25 pb-3 last:border-b-0 last:pb-0"
          >
            <dt className="font-mono text-[10px] font-bold uppercase tracking-[0.05em]">
              {label}
            </dt>
            <dd className="mt-1 whitespace-pre-wrap wrap-anywhere text-sm leading-relaxed">
              {value}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
