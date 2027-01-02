import { LEGACY_PROJECT_ID } from "../lib/project";
import {
  boolean,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";
import {
  AGENT_STEP_ACCESSES,
  AGENT_STEP_STATUSES,
  APPROVAL_STATUSES,
  ESCALATION_SOURCES,
  INCIDENT_SEVERITIES,
  INCIDENT_SOURCES,
  INCIDENT_STATUSES,
  SERVICE_HEALTH_STATUSES,
  STATUS_UPDATE_STATES,
  USER_ROLES,
  type ApprovalActionsConfig,
  type ApprovalExternalRefs,
  type ApprovalPrDraft,
  type IncidentGithubEvidence,
  type IncidentMatchedRunbook,
  type IncidentPostmortem,
  type IncidentRecoveryCheck,
} from "../types/incident";

export const userRoleEnum = pgEnum("user_role", USER_ROLES);
export const serviceCriticalityEnum = pgEnum("service_criticality", INCIDENT_SEVERITIES);
export const serviceHealthStatusEnum = pgEnum("service_health_status", SERVICE_HEALTH_STATUSES);
export const incidentSourceEnum = pgEnum("incident_source", INCIDENT_SOURCES);
export const incidentStatusEnum = pgEnum("incident_status", INCIDENT_STATUSES);
export const incidentSeverityEnum = pgEnum("incident_severity", INCIDENT_SEVERITIES);
export const agentStepAccessEnum = pgEnum("agent_step_access", AGENT_STEP_ACCESSES);
export const agentStepStatusEnum = pgEnum("agent_step_status", AGENT_STEP_STATUSES);
export const approvalStatusEnum = pgEnum("approval_status", APPROVAL_STATUSES);
export const statusUpdateStateEnum = pgEnum("status_update_state", STATUS_UPDATE_STATES);
export const escalationSourceEnum = pgEnum("escalation_source", ESCALATION_SOURCES);

export const healthChecks = pgTable("health_checks", {
  id: uuid("id").defaultRandom().primaryKey(),
  checkedAt: timestamp("checked_at", { withTimezone: true }).defaultNow().notNull(),
});

export const rateLimitHits = pgTable("rate_limit_hits", {
  id: uuid("id").defaultRandom().primaryKey(),
  bucket: text("bucket").notNull(),
  hitAt: timestamp("hit_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  index("rate_hits_bucket_time").on(table.bucket, table.hitAt),
  index("rate_hits_time").on(table.hitAt),
]);

export const projects = pgTable("projects", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: text("name").notNull(),
  webhookHash: text("webhook_hash").unique(),
});

const projectId = () => uuid("project_id").notNull().default(LEGACY_PROJECT_ID).references(() => projects.id);

export const invitations = pgTable("invitations", {
  id: uuid("id").defaultRandom().primaryKey(),
  projectId: uuid("project_id").notNull().references(() => projects.id),
  email: text("email").notNull(),
  tokenHash: text("token_hash").notNull().unique(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
}, (table) => [unique().on(table.projectId, table.email)]);

export const users = pgTable("users", {
  projectId: projectId(),
  id: uuid("id").defaultRandom().primaryKey(),
  email: text("email").notNull().unique(),
  name: text("name").notNull(),
  role: userRoleEnum("role").notNull(),
  passwordHash: text("password_hash").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const passwordResets = pgTable("password_resets", {
  userId: uuid("user_id").primaryKey().references(() => users.id, { onDelete: "cascade" }),
  tokenHash: text("token_hash").notNull().unique(),
  requestedAt: timestamp("requested_at", { withTimezone: true }).notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
});

export const sessions = pgTable("sessions", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  tokenHash: text("token_hash").notNull().unique(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const services = pgTable("services", {
  projectId: projectId(),
  id: uuid("id").defaultRandom().primaryKey(),
  slug: text("slug").notNull(),
  name: text("name").notNull(),
  endpointPath: text("endpoint_path").notNull(),
  criticality: serviceCriticalityEnum("criticality").notNull(),
  archivedAt: timestamp("archived_at", { withTimezone: true }),
  healthStatus: serviceHealthStatusEnum("health_status").default("OPERATIONAL").notNull(),
  description: text("description").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [unique().on(table.projectId, table.slug)]);

export const incidents = pgTable("incidents", {
  projectId: projectId(),
  id: uuid("id").defaultRandom().primaryKey(),
  code: text("code").notNull().unique(),
  source: incidentSourceEnum("source").notNull(),
  title: text("title").notNull(),
  description: text("description").notNull(),
  serviceId: uuid("service_id").references(() => services.id, { onDelete: "set null" }),
  status: incidentStatusEnum("status").default("OPEN").notNull(),
  severity: incidentSeverityEnum("severity").notNull(),
  stackTrace: text("stack_trace"),
  commitSha: text("commit_sha"),
  rootCause: text("root_cause"),
  confidence: integer("confidence"),
  proposedPatch: text("proposed_patch"),
  immediateMitigation: text("immediate_mitigation"),
  githubEvidence: jsonb("github_evidence").$type<IncidentGithubEvidence>(),
  matchedRunbooks: jsonb("matched_runbooks").$type<IncidentMatchedRunbook[]>(),
  mitigatedAt: timestamp("mitigated_at", { withTimezone: true }),
  resolvedAt: timestamp("resolved_at", { withTimezone: true }),
  recoveryCheck: jsonb("recovery_check").$type<IncidentRecoveryCheck>(),
  postmortem: jsonb("postmortem").$type<IncidentPostmortem>(),
  affectedRequests: integer("affected_requests").default(0).notNull(),
  escalatedAt: timestamp("escalated_at", { withTimezone: true }),
  escalationReason: text("escalation_reason"),
  escalationSource: escalationSourceEnum("escalation_source"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const agentSteps = pgTable("agent_steps", {
  id: uuid("id").defaultRandom().primaryKey(),
  incidentId: uuid("incident_id")
    .notNull()
    .references(() => incidents.id, { onDelete: "cascade" }),
  stepOrder: integer("step_order").notNull(),
  toolName: text("tool_name").notNull(),
  access: agentStepAccessEnum("access").notNull(),
  inputArgs: jsonb("input_args").$type<Record<string, unknown>>().notNull(),
  outputSummary: text("output_summary").notNull(),
  durationMs: integer("duration_ms").notNull(),
  status: agentStepStatusEnum("status").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const approvalRequests = pgTable("approval_requests", {
  id: uuid("id").defaultRandom().primaryKey(),
  incidentId: uuid("incident_id")
    .notNull()
    .references(() => incidents.id, { onDelete: "cascade" }),
  status: approvalStatusEnum("status").default("PENDING").notNull(),
  actionsConfig: jsonb("actions_config").$type<ApprovalActionsConfig>().notNull(),
  githubIssueTitle: text("github_issue_title").notNull(),
  githubIssueBody: text("github_issue_body").notNull(),
  statusPageDraft: text("status_page_draft").notNull(),
  clientEmailDraft: text("client_email_draft").notNull(),
  prDraft: jsonb("pr_draft").$type<ApprovalPrDraft>(),
  decidedBy: uuid("decided_by").references(() => users.id, { onDelete: "set null" }),
  decidedAt: timestamp("decided_at", { withTimezone: true }),
  rejectionReason: text("rejection_reason"),
  externalRefs: jsonb("external_refs").$type<ApprovalExternalRefs>(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const statusUpdates = pgTable("status_updates", {
  projectId: projectId(),
  id: uuid("id").defaultRandom().primaryKey(),
  incidentId: uuid("incident_id").references(() => incidents.id, { onDelete: "set null" }),
  serviceId: uuid("service_id").references(() => services.id, { onDelete: "set null" }),
  title: text("title").notNull(),
  message: text("message").notNull(),
  state: statusUpdateStateEnum("state").notNull(),
  isPublic: boolean("is_public").default(true).notNull(),
  publishedAt: timestamp("published_at", { withTimezone: true }).defaultNow().notNull(),
});

export const runbooks = pgTable("runbooks", {
  projectId: projectId(),
  id: uuid("id").defaultRandom().primaryKey(),
  title: text("title").notNull(),
  serviceId: uuid("service_id").references(() => services.id, { onDelete: "set null" }),
  symptomPattern: text("symptom_pattern").notNull(),
  rootCauseSummary: text("root_cause_summary").notNull(),
  resolutionSteps: text("resolution_steps").notNull(),
  sourceIncidentId: uuid("source_incident_id").references(() => incidents.id, {
    onDelete: "set null",
  }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const auditLogs = pgTable("audit_logs", {
  projectId: projectId(),
  id: uuid("id").defaultRandom().primaryKey(),
  actorId: uuid("actor_id").references(() => users.id, { onDelete: "set null" }),
  actorRole: text("actor_role").notNull(),
  incidentId: uuid("incident_id").references(() => incidents.id, { onDelete: "set null" }),
  action: text("action").notNull(),
  metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  index("audit_project_action_time").on(table.projectId, table.action, table.createdAt),
  index("audit_project_actor_time").on(table.projectId, table.actorRole, table.createdAt),
]);
