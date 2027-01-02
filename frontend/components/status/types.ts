export type HealthStatus = "OPERATIONAL" | "DEGRADED" | "OUTAGE";
export type UpdateState = "INVESTIGATING" | "IDENTIFIED" | "MONITORING" | "RESOLVED";

export interface PublicService {
  id: string;
  slug: string;
  name: string;
  endpointPath: string;
  criticality: "P0" | "P1" | "P2" | "P3";
  healthStatus: HealthStatus;
  description: string;
  updatedAt: string | Date;
}

export interface PublicStatusUpdate {
  id: string;
  incidentId: string | null;
  serviceId: string | null;
  serviceSlug: string | null;
  serviceName: string | null;
  title: string;
  message: string;
  state: UpdateState;
  causeConfirmed?: boolean;
  publishedAt: string | Date;
}

export interface PublicStatusData {
  projectName: string;
  overallStatus: HealthStatus;
  updatedAt: string;
  services: PublicService[];
  updates: PublicStatusUpdate[];
}
