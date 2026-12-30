import { and, asc, desc, eq, ilike, or } from "drizzle-orm";
import { findDraftFrame } from "../lib/pr-draft";
import { getDatabase } from "../db";
import { runbooks, services, statusUpdates } from "../db/schema";
import { sendClientNotificationEmail, type SentEmailResult } from "../integrations/email";
import {
  createSandboxDraftPullRequest,
  createSandboxGithubIssue,
  fetchRepoFileContent,
  fetchRecentCommitDiffs,
  type CommitDiffResult,
  type CreatedGithubIssue,
} from "../integrations/github";
import type { IncidentMatchedRunbook, IncidentSeverity, ServiceHealthStatus, StatusUpdateState } from "../types/incident";

export type AgentToolAccess = "read" | "write";

export interface ParsedStackTrace {
  errorType: string;
  errorMessage: string;
  filePath: string | null;
  lineNumber: number | null;
  serviceHints: string[];
  keywords: string[];
}

export interface ServiceRegistryItem {
  id: string;
  slug: string;
  name: string;
  endpointPath: string;
  criticality: IncidentSeverity;
  healthStatus: ServiceHealthStatus;
  description: string;
}

export interface ServiceRegistrySnapshot {
  matchedService: ServiceRegistryItem | null;
  services: ServiceRegistryItem[];
}

export type MatchedRunbook = IncidentMatchedRunbook;

const KNOWN_SERVICE_PATTERNS: Array<{ slug: string; pattern: RegExp }> = [
  { slug: "checkout-api", pattern: /checkout|\/api\/checkout|order/i },
  { slug: "payments-worker", pattern: /payment|worker|concurrency|settlement/i },
  { slug: "db-primary", pattern: /postgres|pool\.acquire|too many clients|pg:\/\/|db-primary|database/i },
  { slug: "notification-service", pattern: /notification|notify|smtp|relay|email|mailer/i },
  { slug: "edge-gateway", pattern: /gateway|ingress|edge|tls|502|504/i },
];

const DIAGNOSTIC_KEYWORDS = [
  "pool",
  "acquire",
  "concurrency",
  "timeout",
  "checkout",
  "payments",
  "retry",
  "relay",
  "smtp",
  "connection",
  "500",
  "503",
];

// --- READ TOOLS (OTONOM) ---

export function parseStackTraceTool(input: {
  stackTrace?: string | null;
  title: string;
  description: string;
}): ParsedStackTrace {
  const combined = [input.title, input.description, input.stackTrace ?? ""].join("\n");
  const lines = (input.stackTrace ?? "")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

  const firstLine = lines[0] ?? input.title;
  const errorMatch = firstLine.match(/^([A-Za-z0-9_]+Error|Error|Exception):\s*(.+)$/);
  const errorType = errorMatch?.[1] ?? "RuntimeIncident";
  const errorMessage = errorMatch?.[2]?.trim() ?? firstLine.slice(0, 200);

  const frame = findDraftFrame(input.stackTrace);
  const serviceHints = KNOWN_SERVICE_PATTERNS.filter(({ pattern }) => pattern.test(combined)).map(
    ({ slug }) => slug,
  );

  const lowerCombined = combined.toLowerCase();
  const keywords = DIAGNOSTIC_KEYWORDS.filter((kw) => lowerCombined.includes(kw));

  return {
    errorType,
    errorMessage,
    filePath: frame?.path ?? null,
    lineNumber: frame?.line ?? null,
    serviceHints,
    keywords,
  };
}

export async function queryServiceRegistryTool(input: {
  projectId: string;
  serviceId?: string | null;
  serviceHints: string[];
}): Promise<ServiceRegistrySnapshot> {
  const { db } = getDatabase();
  const allServices = await db
    .select({
      id: services.id,
      slug: services.slug,
      name: services.name,
      endpointPath: services.endpointPath,
      criticality: services.criticality,
      healthStatus: services.healthStatus,
      description: services.description,
    })
    .from(services)
    .where(eq(services.projectId, input.projectId))
    .orderBy(asc(services.criticality), asc(services.name));

  let matchedService: ServiceRegistryItem | null = null;

  if (input.serviceId) {
    matchedService = allServices.find((svc) => svc.id === input.serviceId) ?? null;
  }

  if (!matchedService && input.serviceHints.length > 0) {
    for (const hint of input.serviceHints) {
      const found = allServices.find((svc) => svc.slug === hint);
      if (found) {
        matchedService = found;
        break;
      }
    }
  }

  return {
    matchedService,
    services: allServices,
  };
}

export async function searchRunbooksTool(input: {
  projectId: string;
  keywords: string[];
  serviceId?: string | null;
}): Promise<MatchedRunbook[]> {
  const { db } = getDatabase();
  const uniqueKeywords = Array.from(
    new Set(input.keywords.map((kw) => kw.trim()).filter((kw) => kw.length >= 3)),
  ).slice(0, 6);

  const conditions = uniqueKeywords.flatMap((keyword) => {
    const pattern = `%${keyword}%`;
    return [
      ilike(runbooks.title, pattern),
      ilike(runbooks.symptomPattern, pattern),
      ilike(runbooks.rootCauseSummary, pattern),
      ilike(runbooks.resolutionSteps, pattern),
    ];
  });

  if (input.serviceId) {
    conditions.push(eq(runbooks.serviceId, input.serviceId));
  }

  const baseQuery = db
    .select({
      id: runbooks.id,
      title: runbooks.title,
      serviceSlug: services.slug,
      symptomPattern: runbooks.symptomPattern,
      rootCauseSummary: runbooks.rootCauseSummary,
      resolutionSteps: runbooks.resolutionSteps,
    })
    .from(runbooks)
    .leftJoin(services, eq(runbooks.serviceId, services.id));

  const rows =
    conditions.length > 0
      ? await baseQuery
          .where(and(eq(runbooks.projectId, input.projectId), or(...conditions)))
          .orderBy(desc(runbooks.createdAt))
          .limit(5)
      : await baseQuery.where(eq(runbooks.projectId, input.projectId)).orderBy(desc(runbooks.createdAt)).limit(3);

  return rows;
}

export async function fetchGithubDiffTool(input: {
  hintPath?: string | null;
}): Promise<CommitDiffResult> {
  return fetchRecentCommitDiffs(input.hintPath ?? undefined);
}

export function fetchRepoFileContentTool(filePath: string) {
  return fetchRepoFileContent(filePath);
}

// --- WRITE / EXTERNAL TOOLS (HANYA BOLEH DIPANGGIL DARI approvals/service.ts) ---

export function createDraftPrTool(input: Parameters<typeof createSandboxDraftPullRequest>[0]) {
  return createSandboxDraftPullRequest(input);
}

export async function createGithubIssueTool(input: {
  title: string;
  body: string;
  labels?: string[];
}): Promise<CreatedGithubIssue> {
  return createSandboxGithubIssue(input);
}

export async function publishStatusUpdateTool(input: {
  projectId: string;
  incidentId: string;
  serviceId: string | null;
  severity: IncidentSeverity;
  title: string;
  message: string;
  state?: StatusUpdateState;
}): Promise<{ statusUpdateId: string; serviceHealthUpdated: ServiceHealthStatus | null }> {
  const { db } = getDatabase();
  const targetHealth: ServiceHealthStatus = input.severity === "P0" ? "OUTAGE" : "DEGRADED";

  const [createdUpdate] = await db
    .insert(statusUpdates)
    .values({
      projectId: input.projectId,
      incidentId: input.incidentId,
      serviceId: input.serviceId,
      title: input.title.trim(),
      message: input.message.trim(),
      state: input.state ?? "IDENTIFIED",
      isPublic: true,
      publishedAt: new Date(),
    })
    .returning({ id: statusUpdates.id });

  if (input.serviceId) {
    await db
      .update(services)
      .set({
        healthStatus: targetHealth,
        updatedAt: new Date(),
      })
      .where(and(eq(services.id, input.serviceId), eq(services.projectId, input.projectId)));
  }

  return {
    statusUpdateId: createdUpdate.id,
    serviceHealthUpdated: input.serviceId ? targetHealth : null,
  };
}

export async function sendClientEmailTool(input: {
  to: string;
  subject: string;
  body: string;
}): Promise<SentEmailResult> {
  return sendClientNotificationEmail(input);
}
