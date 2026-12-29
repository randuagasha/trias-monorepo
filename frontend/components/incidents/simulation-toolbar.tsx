import { Flame, Loader2, Sparkles } from "lucide-react";

export type SimulationScenario = "checkout_pool" | "notification_retry";

export function SimulationToolbar({
  scenario,
  onSimulate,
}: {
  scenario: SimulationScenario | null;
  onSimulate: (scenario: SimulationScenario) => void;
}) {
  return (
    <div className="register-simulation" role="group" aria-label="Simulasikan insiden">
      <span className="case-label">Simulasi</span>
      <button
        type="button"
        disabled={scenario !== null}
        onClick={() => onSimulate("checkout_pool")}
        className="case-button"
      >
        {scenario === "checkout_pool" ? (
          <Loader2 size={14} className="motion-safe:animate-spin" aria-hidden="true" />
        ) : (
          <Flame size={14} aria-hidden="true" />
        )}
        Koneksi checkout penuh
      </button>
      <button
        type="button"
        disabled={scenario !== null}
        onClick={() => onSimulate("notification_retry")}
        className="case-button"
      >
        {scenario === "notification_retry" ? (
          <Loader2 size={14} className="motion-safe:animate-spin" aria-hidden="true" />
        ) : (
          <Sparkles size={14} aria-hidden="true" />
        )}
        Notifikasi berulang
      </button>
    </div>
  );
}
