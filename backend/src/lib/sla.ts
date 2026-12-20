import type {
  IncidentSeverity,
  IncidentSlaInfo,
  IncidentStatus,
  SlaState,
} from "../types/incident";

const SLA_TARGET_MINUTES: Record<IncidentSeverity, number> = {
  P0: 15,
  P1: 30,
  P2: 120,
  P3: 1440,
};

export function computeIncidentSla(input: {
  severity: IncidentSeverity;
  createdAt: Date;
  status: IncidentStatus;
  now?: Date;
  mitigatedAt?: Date | null;
  resolvedAt?: Date | null;
}): IncidentSlaInfo {
  const targetMinutes = SLA_TARGET_MINUTES[input.severity];
  const targetSeconds = targetMinutes * 60;
  const deadlineMs = input.createdAt.getTime() + targetSeconds * 1_000;
  const deadlineAt = new Date(deadlineMs).toISOString();

  if (input.status === "MITIGATED" || input.status === "RESOLVED") {
    const completedAt = input.mitigatedAt ?? input.resolvedAt;
    if (completedAt && completedAt.getTime() > deadlineMs) {
      return {
        targetMinutes,
        deadlineAt,
        remainingSeconds: Math.floor((deadlineMs - completedAt.getTime()) / 1_000),
        isBreached: true,
        state: "BREACHED",
      };
    }

    return {
      targetMinutes,
      deadlineAt,
      remainingSeconds: 0,
      isBreached: false,
      state: "MET",
    };
  }

  const nowMs = (input.now ?? new Date()).getTime();
  const remainingSeconds = Math.floor((deadlineMs - nowMs) / 1_000);
  const isBreached = remainingSeconds <= 0;

  let state: SlaState = "ON_TRACK";
  if (isBreached) {
    state = "BREACHED";
  } else if (remainingSeconds <= Math.floor(targetSeconds * 0.25)) {
    state = "AT_RISK";
  }

  return {
    targetMinutes,
    deadlineAt,
    remainingSeconds,
    isBreached,
    state,
  };
}
