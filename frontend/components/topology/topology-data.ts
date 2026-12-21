"use client";

import { useEffect, useState } from "react";
import type { IncidentListItem } from "@/components/incidents/incident-card";
import type { IncidentDetail } from "@/components/incidents/types";
import type { ServiceHealthStatus, ServiceItem } from "@/components/services/types";
import type { PublicStatusUpdate } from "@/components/status/types";
import { api } from "@/lib/api-client";
import { extractApiError, getAuthHeaders } from "@/lib/auth";
import type { IncidentSeverity, IncidentStatus } from "@/lib/incident-ui";

export type TopologyIncident = Pick<IncidentListItem,
  "id" | "code" | "title" | "severity" | "status" | "createdAt" | "service">
  & Pick<IncidentDetail, "serviceId">;

export type TopologyRunbook = NonNullable<
  Awaited<ReturnType<typeof api.api.runbooks.get>>["data"]
>["items"][number];

type Resource<T> = { state: "loading" }
  | { state: "ready"; items: T[] }
  | { state: "error"; message: string };

interface TopologyItems {
  services: ServiceItem;
  incidents: TopologyIncident;
  runbooks: TopologyRunbook;
  updates: PublicStatusUpdate;
}

type TopologyResources = { [Source in keyof TopologyItems]: Resource<TopologyItems[Source]> };

const loading: TopologyResources = {
  services: { state: "loading" },
  incidents: { state: "loading" },
  runbooks: { state: "loading" },
  updates: { state: "loading" },
};

export function useTopologyData(version: string) {
  const [snapshot, setSnapshot] = useState<{ version: string; resources: TopologyResources }>();

  useEffect(() => {
    let active = true;
    const headers = getAuthHeaders();

    async function load<K extends keyof TopologyItems>(
      key: K,
      request: Promise<{ value: TopologyItems[K][] | undefined; error: unknown }>,
      fallback: string,
    ) {
      let result: Resource<TopologyItems[K]>;
      try {
        const { value, error } = await request;
        result = error || !value
          ? { state: "error", message: extractApiError(error, fallback) }
          : { state: "ready", items: value };
      } catch {
        result = { state: "error", message: fallback };
      }
      if (active) {
        setSnapshot((current) => ({
          version,
          resources: {
            ...(current?.version === version ? current.resources : loading),
            [key]: result,
          },
        }));
      }
    }

    void load("services", api.api.services.get({ headers }).then(
      ({ data, error }) => ({ value: data?.items, error }),
    ), "Registry layanan tidak dapat dimuat.");
    void load("incidents", api.api.incidents.get({ headers, query: {} }).then(
      ({ data, error }) => ({ value: data?.items, error }),
    ), "Daftar insiden tidak dapat dimuat.");
    void load("runbooks", api.api.runbooks.get({ headers, query: {} }).then(
      ({ data, error }) => ({ value: data?.items, error }),
    ), "Runbook tidak dapat dimuat.");
    void load("updates", api.api.status.get().then(
      ({ data, error }) => ({ value: data?.updates, error }),
    ), "Pembaruan status tidak dapat dimuat.");

    return () => { active = false; };
  }, [version]);

  return snapshot?.version === version ? snapshot.resources : loading;
}

export const HEALTH_LABEL: Record<ServiceHealthStatus, string> = {
  OPERATIONAL: "Operasional",
  DEGRADED: "Terdegradasi",
  OUTAGE: "Gangguan",
};

export const INCIDENT_STATUS_LABEL: Record<IncidentStatus, string> = {
  OPEN: "Terbuka",
  INVESTIGATING: "Investigasi",
  WAITING_APPROVAL: "Menunggu persetujuan",
  EXECUTING: "Menjalankan tindakan",
  MITIGATED: "Dimitigasi",
  RESOLVED: "Selesai",
  REJECTED: "Ditolak",
};

export interface TopologyFilters {
  search: string;
  health: "" | ServiceHealthStatus;
  criticality: "" | IncidentSeverity;
  severity: "" | IncidentSeverity;
  status: "" | IncidentStatus;
  association: "" | "with" | "without";
}

export const DEFAULT_FILTERS: TopologyFilters = {
  search: "", health: "", criticality: "", severity: "", status: "", association: "",
};

export interface ServiceGroup {
  service: ServiceItem;
  incidents: TopologyIncident[];
  totalIncidents: number | undefined;
}

export type TopologySelection = { kind: "service" | "incident"; id: string };

export function filterTopology(
  services: ServiceItem[],
  incidents: TopologyIncident[] | undefined,
  filters: TopologyFilters,
) {
  const term = filters.search.trim().toLocaleLowerCase("id");
  const matchesSearch = (value: string) => value.toLocaleLowerCase("id").includes(term);
  const matchesIncident = (incident: TopologyIncident) =>
    (!filters.severity || incident.severity === filters.severity)
    && (!filters.status || incident.status === filters.status);
  const incidentsByService = new Map<string, TopologyIncident[]>();
  const unplaced: TopologyIncident[] = [];
  const serviceIds = new Set(services.map(({ id }) => id));

  for (const incident of incidents ?? []) {
    if (incident.serviceId && serviceIds.has(incident.serviceId)) {
      const group = incidentsByService.get(incident.serviceId);
      if (group) group.push(incident);
      else incidentsByService.set(incident.serviceId, [incident]);
    } else if (!filters.health && !filters.criticality && !filters.association
      && matchesIncident(incident) && matchesSearch(incident.code)) {
      unplaced.push(incident);
    }
  }

  const groups: ServiceGroup[] = [];
  for (const service of services) {
    if (filters.health && service.healthStatus !== filters.health) continue;
    if (filters.criticality && service.criticality !== filters.criticality) continue;
    const related = incidentsByService.get(service.id) ?? [];
    if (filters.association && (!incidents || Boolean(related.length) !== (filters.association === "with"))) continue;
    const serviceMatches = [service.name, service.slug, service.endpointPath].some(matchesSearch);
    const visible = related.filter((incident) =>
      matchesIncident(incident) && (serviceMatches || matchesSearch(incident.code)),
    );
    if ((!serviceMatches || filters.severity || filters.status) && !visible.length) continue;
    groups.push({ service, incidents: visible, totalIncidents: incidents ? related.length : undefined });
  }

  return { groups, unplaced };
}
