import Link from "next/link";
import { AlertTriangle, ArrowUpRight } from "lucide-react";
import {
  INCIDENT_STATUS_LABEL,
  ESCALATION_SOURCE_LABEL,
  isEscalationActive,
  escalationMessage,
  SEVERITY_BADGE_CLASS,
  SLA_STATE_LABEL,
  formatRemainingDuration,
  formatTimestamp,
  type EscalationSource,
  type IncidentSeverity,
  type IncidentStatus,
  type SlaState,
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
  affectedRequests: number | null;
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
    <li className="register-row">
      <div className="register-story">
        <strong className="register-code">{item.code}</strong>
        <h3><Link href={href}>{item.title}</Link></h3>
      </div>

      <div className="register-row-status">
        <span className={`case-marker ${SEVERITY_BADGE_CLASS[item.severity]}`}>{item.severity}</span>
        <span className="register-status" data-status={item.status}>{INCIDENT_STATUS_LABEL[item.status]}</span>
      </div>

      <div className="register-service">
        <span className="sr-only">Layanan terdampak</span>
        <strong>{item.service?.name ?? "Belum dipetakan"}</strong>
        {item.service && <code>{item.service.slug}</code>}
      </div>

      <div className="register-sla" data-sla={item.sla.state}>
        <strong>{SLA_STATE_LABEL[item.sla.state]}</strong>
        <span>{item.sla.state === "MET"
          ? `Target ${item.sla.targetMinutes} menit`
          : formatRemainingDuration(item.sla.remainingSeconds)}</span>
      </div>

      <div className="register-row-end">
        <time dateTime={new Date(item.createdAt).toJSON() ?? undefined}>{formatTimestamp(item.createdAt)}</time>
        <Link href={href} className="register-open" aria-label={`Buka insiden ${item.code}`}>
          Buka insiden <ArrowUpRight size={14} aria-hidden="true" />
        </Link>
      </div>

      {item.escalatedAt !== null && isEscalationActive(item.status) && (
        <p className="register-escalation">
          <AlertTriangle size={15} aria-hidden="true" />
          <strong>Eskalasi{item.escalationSource ? ` · ${ESCALATION_SOURCE_LABEL[item.escalationSource]}` : ""}</strong>
          <span>{item.escalationReason ? escalationMessage(item.escalationReason) : "Perlu ditinjau Tech Lead"}</span>
        </p>
      )}
    </li>
  );
}
