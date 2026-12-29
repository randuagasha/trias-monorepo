import type { IncidentDetail } from "./types";

export function draftTarget(incident: IncidentDetail, target: string) {
  const trace = incident.stackTrace?.replaceAll("\\", "/") ?? "";
  const frame = trace.match(/(?:^|[\s(/])(src\/[^\n:()]+?\.[cm]?[jt]sx?):(\d+)/m);
  const hint = incident.agentSteps.find((step) => step.toolName === "fetch_github_diff")?.inputArgs.hintPath;
  const hintPath = typeof hint === "string" ? hint.replaceAll("\\", "/").replace(/^.*\/src\//, "src/") : null;
  const path = frame?.[1] ?? hintPath;
  const evidence = incident.githubEvidence?.matchedFile;
  const traceMismatch = Boolean(path && path !== target && (path.startsWith("src/") || !path.endsWith("/" + target)));
  const evidenceMismatch = Boolean(evidence && evidence !== target);
  return { path, line: frame?.[2], traceMismatch, evidenceMismatch, mismatch: traceMismatch || evidenceMismatch };
}
