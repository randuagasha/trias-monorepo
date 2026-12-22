"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api-client";
import { getAuthHeaders } from "@/lib/auth";
import type { IncidentListItem } from "@/components/incidents/incident-card";
import type { IncidentDetail } from "@/components/incidents/types";

export type ServiceIncident = Pick<IncidentListItem, "id" | "code" | "title" | "status" | "severity" | "createdAt">
  & Pick<IncidentDetail, "serviceId">;
export type ServiceRunbook = Pick<
  NonNullable<Awaited<ReturnType<typeof api.api.runbooks.get>>["data"]>["items"][number],
  "id" | "serviceId" | "title" | "rootCauseSummary"
>;

type ContextResult<T> = { version: string; items: T[] | null };

export function useRegistryContext(version: string) {
  const [incidents, setIncidents] = useState<ContextResult<ServiceIncident>>();
  const [runbooks, setRunbooks] = useState<ContextResult<ServiceRunbook>>();

  useEffect(() => {
    let active = true;
    const headers = getAuthHeaders();

    void api.api.incidents.get({ headers, query: {} }).then(
      ({ data, error }) => {
        if (active) setIncidents({ version, items: error ? null : data?.items ?? null });
      },
      () => { if (active) setIncidents({ version, items: null }); },
    );

    void api.api.runbooks.get({ headers, query: {} }).then(
      ({ data, error }) => {
        if (active) setRunbooks({ version, items: error ? null : data?.items ?? null });
      },
      () => { if (active) setRunbooks({ version, items: null }); },
    );

    return () => { active = false; };
  }, [version]);

  return {
    incidents: incidents?.version === version ? incidents.items : undefined,
    runbooks: runbooks?.version === version ? runbooks.items : undefined,
  };
}

export function isActiveIncident({ status }: ServiceIncident) {
  return status !== "RESOLVED" && status !== "REJECTED";
}
