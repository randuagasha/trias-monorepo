import type { IncidentSeverity } from "@/lib/incident-ui";

export type ServiceHealthStatus = "OPERATIONAL" | "DEGRADED" | "OUTAGE";

export interface ServiceItem {
  id: string;
  slug: string;
  name: string;
  endpointPath: string;
  criticality: IncidentSeverity;
  healthStatus: ServiceHealthStatus;
  description: string;
  updatedAt: string | Date;
}

export type ServiceFields = Pick<ServiceItem, "name" | "endpointPath" | "criticality" | "healthStatus" | "description">;
