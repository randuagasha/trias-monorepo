export const INCIDENT_STATUSES = [
  "OPEN",
  "INVESTIGATING",
  "WAITING_APPROVAL",
  "EXECUTING",
  "MITIGATED",
  "RESOLVED",
  "REJECTED",
] as const;

export type IncidentStatus = (typeof INCIDENT_STATUSES)[number];

export const INCIDENT_SEVERITIES = ["P0", "P1", "P2", "P3"] as const;

export type IncidentSeverity = (typeof INCIDENT_SEVERITIES)[number];

export const INCIDENT_SOURCES = ["WEBHOOK", "CLIENT_REPORT", "SIMULATION"] as const;

export type IncidentSource = (typeof INCIDENT_SOURCES)[number];

export const USER_ROLES = ["TECH_LEAD", "DEVELOPER"] as const;

export type UserRole = (typeof USER_ROLES)[number];

export const SERVICE_HEALTH_STATUSES = [
  "OPERATIONAL",
  "DEGRADED",
  "OUTAGE",
] as const;

export type ServiceHealthStatus = (typeof SERVICE_HEALTH_STATUSES)[number];

export const AGENT_STEP_ACCESSES = ["read", "write"] as const;

export type AgentStepAccess = (typeof AGENT_STEP_ACCESSES)[number];

export const AGENT_STEP_STATUSES = [
  "RUNNING",
  "COMPLETE",
  "FAILED",
  "REVIEW",
] as const;

export type AgentStepStatus = (typeof AGENT_STEP_STATUSES)[number];

export const APPROVAL_STATUSES = [
  "PENDING",
  "APPROVED",
  "EXECUTING",
  "EXECUTED",
  "REJECTED",
] as const;

export type ApprovalStatus = (typeof APPROVAL_STATUSES)[number];

export const STATUS_UPDATE_STATES = [
  "INVESTIGATING",
  "IDENTIFIED",
  "MONITORING",
  "RESOLVED",
] as const;

export type StatusUpdateState = (typeof STATUS_UPDATE_STATES)[number];

export interface ApprovalActionsConfig {
  createGithubIssue: boolean;
  updateStatusPage: boolean;
  sendClientEmail: boolean;
  createDraftPr?: boolean;
}

export interface PricingCheck {
  headSha: string;
  runId: number | null;
  runUrl: string | null;
  attempt: number | null;
  status: string;
  conclusion: string | null;
  durationSeconds: number | null;
  checkedAt: string;
}

export type PublicationHealth = Exclude<ServiceHealthStatus, "OPERATIONAL">;

export interface ApprovalExternalRefs {
  publishedHealth?: PublicationHealth;
  pricingCheck?: PricingCheck;
  githubIssueUrl?: string;
  githubIssueNumber?: number;
  githubPrUrl?: string;
  githubPrNumber?: number;
  githubPrBranch?: string;
  statusUpdateId?: string;
  statusPageState?: Exclude<StatusUpdateState, "RESOLVED">;
  clientEmailId?: string;
}

export const ESCALATION_SOURCES = [
  "AI_LOW_CONFIDENCE",
  "TOOL_FAILURE",
  "SLA_BREACH",
  "MANUAL_ESCALATION",
] as const;

export type EscalationSource = (typeof ESCALATION_SOURCES)[number];

export type SlaState = "ON_TRACK" | "AT_RISK" | "BREACHED" | "MET";

export interface IncidentSlaInfo {
  targetMinutes: number;
  deadlineAt: string;
  remainingSeconds: number;
  isBreached: boolean;
  state: SlaState;
}

export interface RecoveryPrStatus {
  headSha?: string;
  prNumber: number;
  prUrl: string;
  state: "open" | "closed";
  draft: boolean;
  merged: boolean;
  checkedAt: string;
  warning: string | null;
}

export interface PricingRecovery {
  targetPath: "/health/checks/pricing";
  checkedAt: string;
  httpStatus: number | null;
  status: "PASSED" | "FAILED" | "UNVERIFIED";
  cases: { discount: number; expected: number; actual: number | null; error: string | null }[];
  error: string | null;
}

export interface IncidentRecoveryCheck {
  functionalPricing?: PricingRecovery;
  status: "PASSED" | "FAILED";
  checkedAt: string;
  targetPath: string;
  httpStatus: number | null;
  avgLatencyMs: number | null;
  totalSamples: number;
  passedSamples: number;
  summary: string;
  error: string | null;
  prStatus: RecoveryPrStatus | null;
  pricingCheck?: PricingCheck | null;
}

export interface IncidentPostmortem {
  generatedAt: string;
  incidentCode: string;
  severity: IncidentSeverity;
  slaOutcome: "MET" | "BREACHED";
  summary: string;
  rootCause: string;
  impact: string;
  mitigationAndFix: string;
  recoveryEvidence: string;
  preventionNotes: string;
}

export interface ApprovalPrDraft {
  title: string;
  body: string;
  targetFilePath: string;
  updatedFileContent: string;
  testFilePath: string;
  testFileContent: string;
}

export interface IncidentGithubEvidence {
  repository: string;
  commitSha: string;
  shortSha: string;
  commitMessage: string;
  author: string;
  committedAt: string;
  commitUrl: string;
  matchedFile: string | null;
  changedFiles: string[];
  diffSnippet: string;
}

export interface IncidentMatchedRunbook {
  id: string;
  title: string;
  serviceSlug: string | null;
  symptomPattern: string;
  rootCauseSummary: string;
  resolutionSteps: string;
}
