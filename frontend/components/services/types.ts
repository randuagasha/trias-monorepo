import type { IncidentSeverity } from "@/lib/incident-ui";

export type ServiceHealthStatus = "OPERATIONAL" | "DEGRADED" | "OUTAGE";

export const SERVICE_HEALTH_LABEL: Record<ServiceHealthStatus, string> = {
  OPERATIONAL: "Operasional",
  DEGRADED: "Terdegradasi",
  OUTAGE: "Gangguan",
};

export const SERVICE_PRIORITIES = ["P0", "P1", "P2", "P3"] as const;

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
