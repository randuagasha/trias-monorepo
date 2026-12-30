import type { ApprovalPrDraft } from "../types/incident";

export const MAX_SOURCE_FILE_BYTES = 20 * 1024;
export const MAX_UPDATED_FILE_BYTES = 40 * 1024;
export const MAX_TEST_FILE_BYTES = 20 * 1024;
export const MAX_DRAFT_TITLE_LENGTH = 240;
export const MAX_DRAFT_BODY_LENGTH = 10_000;
export const MAX_REPO_PATH_LENGTH = 512;

export function getIncidentBranchSlug(incidentCode: string): string {
  return incidentCode.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

export function getRegressionTestPath(incidentCode: string): string {
  return `tests/regression-${getIncidentBranchSlug(incidentCode)}.test.ts`;
}

export function isSafeRepoPath(path: string): boolean {
  return (
    path.length <= MAX_REPO_PATH_LENGTH &&
    !/[\\:%\x00-\x1f\x7f]/.test(path) &&
    path.split("/").every((part) => part.length > 0 && part === part.trim() && !part.startsWith("."))
  );
}

export function sandboxSourcePath(hint?: string | null): string | null {
  const normalized = hint?.replaceAll("\\", "/");
  if (!normalized || /(?:^|\/)(?:node_modules|\.\.)(?:\/|$)/.test(normalized)) return null;
  const path = normalized.match(/(?:^|\/)(src\/(?:services|workers|db)\/[\w./-]+\.[cm]?[jt]sx?)$/)?.[1];
  return path && isSafeRepoPath(path) ? path : null;
}

export function findDraftFrame(stackTrace?: string | null) {
  for (const raw of stackTrace?.split("\n") ?? []) {
    const line = raw.trim().replaceAll("\\", "/");
    if (line.includes("node_modules/") || line.includes("../")) continue;
    const frame = line.match(/(?:^|[\s(/@])(src\/(?:services|workers|db)\/[\w./-]+\.[cm]?[jt]sx?):(\d+)(?::\d+)?\)?$/);
    const path = sandboxSourcePath(frame?.[1]);
    if (frame && path) return { path, line: Number(frame[2]) };
  }
  return null;
}

export function checkDraftTarget(
  stackTrace: string | null,
  evidencePath: string | null | undefined,
  target: string,
) {
  const frame = findDraftFrame(stackTrace);
  const traceMismatch = frame?.path !== target;
  const evidenceMismatch = evidencePath !== target;
  return {
    path: frame?.path, line: frame?.line, traceMismatch, evidenceMismatch,
    mismatch: traceMismatch || evidenceMismatch,
  };
}

function isNonEmptyText(value: unknown, limit: number): value is string {
  return typeof value === "string" && Boolean(value.trim()) && value.length <= limit;
}

function isBoundedFileContent(value: unknown, maxBytes: number): boolean {
  return isNonEmptyText(value, maxBytes) &&
    !value.includes("\0") &&
    Buffer.byteLength(value, "utf8") <= maxBytes;
}

export function isApprovalPrDraft(value: unknown): value is ApprovalPrDraft {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;

  const draft = value as Record<string, unknown>;
  return (
    isNonEmptyText(draft.title, MAX_DRAFT_TITLE_LENGTH) &&
    isNonEmptyText(draft.body, MAX_DRAFT_BODY_LENGTH) &&
    typeof draft.targetFilePath === "string" && isSafeRepoPath(draft.targetFilePath) &&
    typeof draft.testFilePath === "string" && isSafeRepoPath(draft.testFilePath) &&
    draft.testFilePath !== draft.targetFilePath &&
    isBoundedFileContent(draft.updatedFileContent, MAX_UPDATED_FILE_BYTES) &&
    isBoundedFileContent(draft.testFileContent, MAX_TEST_FILE_BYTES)
  );
}
