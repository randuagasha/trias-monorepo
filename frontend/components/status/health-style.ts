import type { HealthStatus } from "./types";

export const HEALTH_STYLE: Record<
  HealthStatus,
  { bg: string; label: string; headline: string; subtext: string }
> = {
  OPERATIONAL: {
    bg: "bg-[var(--color-sage)]",
    label: "Normal",
    headline: "Semua layanan dilaporkan normal",
    subtext: "Status ini berdasarkan laporan tim. Pemeriksaan otomatis dicatat terpisah.",
  },
  DEGRADED: {
    bg: "bg-[var(--color-powder-blue)]",
    label: "Terganggu",
    headline: "Sebagian layanan terganggu",
    subtext: "Tim kami sedang menangani gangguan dan memantau layanan yang terdampak.",
  },
  OUTAGE: {
    bg: "bg-[var(--color-dusty-rose)]",
    label: "Terhenti",
    headline: "Ada layanan yang terhenti",
    subtext: "Tim kami sedang memulihkan layanan yang terdampak.",
  },
};
