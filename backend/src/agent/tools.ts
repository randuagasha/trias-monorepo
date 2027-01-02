import { and, asc, desc, eq, ilike, or } from "drizzle-orm";
import { suggestPublicationHealth } from "../modules/services/service";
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
import type { IncidentMatchedRunbook, IncidentSeverity, PublicationHealth, ServiceHealthStatus, StatusUpdateState } from "../types/incident";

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

type ServiceHint = Pick<ServiceRegistryItem, "id" | "slug" | "name" | "endpointPath">;

function detectService(text: string, registry: ServiceHint[], serviceId?: string | null) {
  if (serviceId) {
    const assigned = registry.find((service) => service.id === serviceId);
    return assigned ? [assigned.slug] : [];
  }
  const words = new Set(text.toLowerCase().match(/[\p{L}\p{N}_-]+(?:\.[\p{L}\p{N}_-]+)*/gu) ?? []);
  const paths = new Set(text.match(/\/[\w./-]+/g)?.map((path) => path.replace(/[./]+$/, "")) ?? []);
  const normalized = " " + text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ") + " ";
  const matches = [
    (service: ServiceHint) => words.has(service.slug.toLowerCase()),
    (service: ServiceHint) => service.endpointPath !== "/" && paths.has(service.endpointPath.replace(/\/+$/, "")),
    (service: ServiceHint) => {
      const name = service.name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
      return name.length >= 3 && normalized.includes(" " + name + " ");
    },
  ];
  for (const matchesSignal of matches) {
    const candidates = registry.filter(matchesSignal);
    if (candidates.length) return candidates.length === 1 ? [candidates[0].slug] : [];
  }
  return [];
}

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
  registry?: ServiceHint[];
  serviceId?: string | null;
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
  const serviceHints = detectService(combined, input.registry ?? [], input.serviceId);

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

export function queryServiceRegistryTool(input: {
  registry: ServiceRegistryItem[];
  serviceId?: string | null;
  serviceHints: string[];
}): ServiceRegistrySnapshot {
  const matchedService = input.registry.find((service) =>
    input.serviceId ? service.id === input.serviceId : service.slug === input.serviceHints[0],
  );
  if (!matchedService) return { matchedService: null, services: input.registry };
  const { id, slug, name, endpointPath, criticality, healthStatus, description } = matchedService;
  return {
    matchedService: { id, slug, name, endpointPath, criticality, healthStatus, description },
    services: input.registry,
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
  targetHealth?: PublicationHealth;
}) {
  const { db } = getDatabase();
  return db.transaction(async (tx) => {
    let serviceHealthUpdated: PublicationHealth | null = null;
    if (input.serviceId) {
      const scope = and(eq(services.id, input.serviceId), eq(services.projectId, input.projectId));
      const [service] = await tx.select({ health: services.healthStatus, archivedAt: services.archivedAt })
        .from(services).where(scope).for("update");
      if (!service || service.archivedAt) throw new Error("Layanan tidak aktif.");
      serviceHealthUpdated = input.targetHealth ?? suggestPublicationHealth(input.severity, service.health);
      await tx.update(services).set({ healthStatus: serviceHealthUpdated, updatedAt: new Date() }).where(scope);
    }

    const [update] = await tx.insert(statusUpdates).values({
      projectId: input.projectId,
      incidentId: input.incidentId,
      serviceId: input.serviceId,
      title: input.title.trim(),
      message: input.message.trim(),
      state: input.state ?? "INVESTIGATING",
      isPublic: true,
      publishedAt: new Date(),
    }).returning({ id: statusUpdates.id });
    return { statusUpdateId: update.id, serviceHealthUpdated };
  });
}

export async function sendClientEmailTool(input: {
  to: string;
  subject: string;
  body: string;
}): Promise<SentEmailResult> {
  return sendClientNotificationEmail(input);
}
