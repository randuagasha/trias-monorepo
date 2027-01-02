import type {
  EscalationSource,
  IncidentSeverity,
  IncidentStatus,
  SlaState,
} from "@/lib/incident-ui";

import type {
  ApprovalActionsConfig,
  ApprovalExternalRefs,
  ApprovalPrDraft,
  IncidentGithubEvidence,
  IncidentMatchedRunbook,
  IncidentPostmortem,
  IncidentRecoveryCheck,
  PricingCheck,
} from "../../../backend/src/types/incident";

export type { PricingCheck, ApprovalActionsConfig, ApprovalExternalRefs, ApprovalPrDraft, IncidentPostmortem, IncidentRecoveryCheck };

export type AgentStepStatus = "RUNNING" | "COMPLETE" | "FAILED" | "REVIEW";
export type ApprovalStatus =
  | "PENDING"
  | "APPROVED"
  | "EXECUTING"
  | "EXECUTED"
  | "REJECTED";

export interface IncidentServiceSummary {
  id: string;
  slug: string;
  name: string;
  endpointPath: string;
  criticality: IncidentSeverity;
  healthStatus: "OPERATIONAL" | "DEGRADED" | "OUTAGE";
  description: string;
}

export interface AgentStepItem {
  id: string;
  incidentId: string;
  stepOrder: number;
  toolName: string;
  access: "read" | "write";
  inputArgs: Record<string, unknown>;
  outputSummary: string;
  durationMs: number;
  status: AgentStepStatus;
  createdAt: string | Date;
}

export interface ApprovalRequestItem {
  id: string;
  incidentId: string;
  status: ApprovalStatus;
  actionsConfig: ApprovalActionsConfig;
  githubIssueTitle: string;
  githubIssueBody: string;
  statusPageDraft: string;
  clientEmailDraft: string;
  prDraft: ApprovalPrDraft | null;
  decidedBy: string | null;
  decidedAt: string | Date | null;
  rejectionReason: string | null;
  externalRefs: ApprovalExternalRefs | null;
  createdAt: string | Date;
  updatedAt: string | Date;
}

export interface IncidentSlaInfo {
  targetMinutes: number;
  deadlineAt: string;
  remainingSeconds: number;
  isBreached: boolean;
  state: SlaState;
}

export interface IncidentDetail {
  hasManagedIntegrations: boolean;
  suggestedHealth: "OUTAGE" | "DEGRADED" | null;
  id: string;
  code: string;
  source: "WEBHOOK" | "CLIENT_REPORT" | "SIMULATION";
  title: string;
  description: string;
  serviceId: string | null;
  status: IncidentStatus;
  severity: IncidentSeverity;
  stackTrace: string | null;
  commitSha: string | null;
  rootCause: string | null;
  confidence: number | null;
  proposedPatch: string | null;
  immediateMitigation: string | null;
  githubEvidence: IncidentGithubEvidence | null;
  matchedRunbooks: IncidentMatchedRunbook[] | null;
  mitigatedAt: string | Date | null;
  resolvedAt: string | Date | null;
  recoveryCheck: IncidentRecoveryCheck | null;
  postmortem: IncidentPostmortem | null;
  affectedRequests: number | null;
  escalatedAt: string | Date | null;
  escalationReason: string | null;
  escalationSource: EscalationSource | null;
  createdAt: string | Date;
  updatedAt: string | Date;
  service: IncidentServiceSummary | null;
  agentSteps: AgentStepItem[];
  approvalRequests: ApprovalRequestItem[];
  sla: IncidentSlaInfo;
}

export interface LiveEscalationOverride {
  escalatedAt: string;
  escalationSource: EscalationSource;
  escalationReason: string;
  alertEmailSent: boolean;
  alertEmailError?: string;
}

export type InvestigationSseEvent =
  | { type: "external_task_ready"; taskId: string }
  | {
      type: "step_started";
      stepOrder: number;
      toolName: string;
      message: string;
    }
  | {
      type: "step_completed";
      stepOrder: number;
      toolName: string;
      status: AgentStepStatus;
      durationMs: number;
      outputSummary: string;
    }
  | {
      type: "step_failed";
      stepOrder: number;
      toolName: string;
      durationMs: number;
      error: string;
    }
  | {
      type: "incident_escalated";
      incidentId: string;
      incidentCode: string;
      escalationSource: EscalationSource;
      escalationReason: string;
      escalatedAt: string;
      alertEmailSent: boolean;
      alertEmailError?: string;
    }
  | {
      type: "investigation_ready";
      incidentId: string;
      incidentCode: string;
      approvalRequestId: string;
      status: "WAITING_APPROVAL";
      severity: IncidentSeverity;
      confidence: number;
      rootCause: string;
      modelUsed: string;
      escalated: boolean;
      escalationSource: EscalationSource | null;
    }
  | {
      type: "error";
      incidentId: string;
      message: string;
    };

export interface ApprovalActionError {
  action: "create_github_issue" | "publish_status_update" | "send_client_email" | "create_draft_pr";
  error: string;
}
