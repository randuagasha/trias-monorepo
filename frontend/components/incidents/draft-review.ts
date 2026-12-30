import { checkDraftTarget } from "../../../backend/src/lib/pr-draft";
import type { IncidentDetail } from "./types";

export function draftTarget(incident: IncidentDetail, target: string) {
  return checkDraftTarget(incident.stackTrace, incident.githubEvidence?.matchedFile, target);
}
