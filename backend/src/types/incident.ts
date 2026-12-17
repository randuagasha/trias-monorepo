export type IncidentStatus =
  | "OPEN"
  | "INVESTIGATING"
  | "WAITING_APPROVAL"
  | "EXECUTING"
  | "MITIGATED"
  | "RESOLVED"
  | "REJECTED";

export type IncidentSeverity = "P0" | "P1" | "P2" | "P3";
