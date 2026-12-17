import type { IncidentSeverity, IncidentStatus } from "../types/incident";

export interface InvestigationContext {
  incidentId: string;
  severity: IncidentSeverity;
  status: IncidentStatus;
}
