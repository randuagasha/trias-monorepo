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
  const href = `/incidents/${item.id}`;

  return (
    <article className="register-row">
      <div className="register-row-identity">
        <strong className="register-code">{item.code}</strong>
        <div className="case-markers">
          <span className={`case-marker ${SEVERITY_BADGE_CLASS[item.severity]}`}>{item.severity}</span>
          <span className={`case-marker ${STATUS_BADGE_CLASS[item.status]}`}>{item.status}</span>
        </div>
        <span className={`case-marker register-sla ${SLA_BADGE_CLASS[item.sla.state]}`}>
          <Clock size={12} aria-hidden="true" />
          {SLA_STATE_LABEL[item.sla.state]}{" "}
          {item.sla.state === "MET"
            ? `(${item.sla.targetMinutes}m)`
            : `(${formatRemainingDuration(item.sla.remainingSeconds)})`}
        </span>
      </div>

      <div className="register-story">
        <h2><Link href={href}>{item.title}</Link></h2>
        <p>{item.description}</p>
        <span className="register-service">
          <Server size={14} aria-hidden="true" />
          <span>{item.service ? `${item.service.name} · ${item.service.slug}` : "Layanan belum dipetakan"}</span>
        </span>
      </div>

      <dl className="register-metadata">
        <div><dt>Dampak</dt><dd>{item.affectedRequests} req</dd></div>
        <div><dt>Dilaporkan</dt><dd>{formatTimestamp(item.createdAt)}</dd></div>
        <div><dt>Sumber</dt><dd>{item.source}</dd></div>
        {item.commitSha && <div><dt>Commit</dt><dd>{item.commitSha}</dd></div>}
        {item.confidence !== null && <div><dt>Keyakinan AI</dt><dd>{item.confidence}%</dd></div>}
      </dl>

      <Link href={href} className="register-open" aria-label={`Buka insiden ${item.code}`}>
        <span>Buka kasus</span><ArrowUpRight size={16} aria-hidden="true" />
      </Link>

      {item.escalatedAt !== null && (
        <p className="register-escalation">
          <AlertTriangle size={15} aria-hidden="true" />
          <strong>Eskalasi{item.escalationSource ? ` · ${ESCALATION_SOURCE_LABEL[item.escalationSource]}` : ""}</strong>
          <span>{item.escalationReason ?? "Perlu ditinjau Tech Lead"}</span>
        </p>
      )}
    </article>
  );
}