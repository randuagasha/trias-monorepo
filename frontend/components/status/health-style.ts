import type { HealthStatus } from "./types";

export const HEALTH_STYLE: Record<
  HealthStatus,
  { bg: string; label: string; headline: string; subtext: string }
> = {
  OPERATIONAL: {
    bg: "bg-[var(--color-sage)]",
    label: "OPERATIONAL",
    headline: "All systems operational",
    subtext: "Core services are responding normally.",
  },
  DEGRADED: {
    bg: "bg-[var(--color-powder-blue)]",
    label: "DEGRADED",
    headline: "Some services are degraded",
    subtext: "Engineering is monitoring and mitigating the affected services.",
  },
  OUTAGE: {
    bg: "bg-[var(--color-dusty-rose)]",
    label: "OUTAGE",
    headline: "A service outage is being addressed",
    subtext: "Engineering has identified an active incident and is prioritizing recovery.",
  },
};
