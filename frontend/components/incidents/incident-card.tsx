import Link from "next/link";
import { AlertTriangle, ArrowUpRight, Clock, Server } from "lucide-react";
import {
ESCALATION_SOURCE_LABEL,SEVERITY_BADGE_CLASS,SLA_BADGE_CLASS,SLA_STATE_LABEL,
STATUS_BADGE_CLASS,formatRemainingDuration,formatTimestamp,
type EscalationSource,type IncidentSeverity,type IncidentStatus,type SlaState,
} from "@/lib/incident-ui";

export interface IncidentListItem {
  id: string;
  code: string;
  source: string;
  title: string;
  description: string;
  status: IncidentStatus;
  severity: IncidentSeverity;
  commitSha: string | null;
  confidence: number | null;
  affectedRequests: number;
  escalatedAt: string | Date | null;
  escalationReason: string | null;
  escalationSource: EscalationSource | null;
  createdAt: string | Date;
  service: {
    id: string;
    slug: string;
    name: string;
    criticality: IncidentSeverity;
    healthStatus: string;
  } | null;
  sla: {
    targetMinutes: number;
    deadlineAt: string;
    remainingSeconds: number;
    isBreached: boolean;
    state: SlaState;
  };
}

export function IncidentCard({ item }: { item: IncidentListItem }) {
  const isEscalated = item.escalatedAt !== null;

  return (
    <article
            className={`min-w-0 border border-[var(--color-charcoal)] bg-white ${
        isEscalated ? "border-l-4 border-l-[var(--color-dusty-rose)]" : ""
      }`}
    >
      {isEscalated && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-charcoal)]/30 bg-[var(--color-dusty-rose)]/45 px-4 py-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.08em]">
          <span className="inline-flex items-center gap-1.5">
            <AlertTriangle size={12} strokeWidth={2.4} aria-hidden="true" />
            <span>
              ESCALATED
              {item.escalationSource
                ? ` // ${ESCALATION_SOURCE_LABEL[item.escalationSource]}`
                : ""}
            </span>
          </span>
          <span className="min-w-0 wrap-anywhere font-medium normal-case tracking-normal">
            {item.escalationReason ?? "Needs Tech Lead review"}
          </span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 p-4 lg:grid-cols-[1fr_auto] lg:items-center">
        <div className="min-w-0">
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs font-extrabold tracking-[0.06em]">
              {item.code}
            </span>
            <span
              className={`rounded-none px-2 py-0.5 font-mono text-[10px] font-bold uppercase ${SEVERITY_BADGE_CLASS[item.severity]}`}
            >
              {item.severity}
            </span>
            <span
              className={`rounded-none px-2 py-0.5 font-mono text-[10px] font-bold uppercase ${STATUS_BADGE_CLASS[item.status]}`}
            >
              {item.status}
            </span>
            <span
              className={`inline-flex items-center gap-1 rounded-none px-2 py-0.5 font-mono text-[10px] font-bold uppercase ${SLA_BADGE_CLASS[item.sla.state]}`}
            >
              <Clock size={10} aria-hidden="true" />
              <span>
                {SLA_STATE_LABEL[item.sla.state]}
                {item.sla.state !== "MET"
                  ? ` (${formatRemainingDuration(item.sla.remainingSeconds)})`
                  : ` (${item.sla.targetMinutes}m)`}
              </span>
            </span>
          </div>

          <Link
            href={`/incidents/${item.id}`}
            className="block wrap-anywhere text-base font-bold leading-snug text-[var(--color-charcoal)] no-underline hover:underline"
          >
            {item.title}
          </Link>

          <p className="mt-1 line-clamp-2 wrap-anywhere text-xs leading-relaxed text-[var(--color-muted-on-light)]">
            {item.description}
          </p>

          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[10px] font-semibold text-[var(--color-muted-on-light)]">
            <span className="inline-flex min-w-0 items-center gap-1 text-[var(--color-charcoal)]">
              <Server size={11} aria-hidden="true" />
              <span>
                {item.service
                  ? `${item.service.name} (${item.service.slug})`
                  : "Unmapped service"}
              </span>
            </span>
            <span>{item.source}</span>
            <span>Impact: {item.affectedRequests} req</span>
            {item.commitSha && <span className="min-w-0 wrap-anywhere">Commit: {item.commitSha}</span>}
            {item.confidence !== null && (
              <span>Confidence: {item.confidence}%</span>
            )}
            <span>Reported: {formatTimestamp(item.createdAt)}</span>
          </div>
        </div>

        <div className="flex items-center justify-end">
          <Link
            href={`/incidents/${item.id}`}
            className="inline-flex min-h-10 items-center gap-2 rounded-none border border-[var(--color-charcoal)] bg-[var(--color-paper)] px-3.5 font-mono text-[10px] font-bold uppercase tracking-[0.1em] text-[var(--color-charcoal)] no-underline transition-colors duration-120 ease-out hover:bg-[var(--color-sage)] motion-reduce:transition-none"
          >
            <span>Open incident</span>
            <ArrowUpRight size={14} strokeWidth={2.2} aria-hidden="true" />
          </Link>
        </div>
      </div>
    </article>
  );
}
