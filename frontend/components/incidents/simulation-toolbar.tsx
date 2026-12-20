import { Flame, Loader2, Sparkles } from "lucide-react";

export type SimulationScenario = "checkout_pool" | "notification_retry";

export function SimulationToolbar({ scenario, onSimulate }: {
  scenario: SimulationScenario | null;
  onSimulate: (scenario: SimulationScenario) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2" aria-label="Simulate an incident">
      <span className="mr-1 font-mono text-xs text-[var(--color-muted-on-light)]">Simulate</span>
      <button type="button" disabled={scenario !== null} onClick={() => onSimulate("checkout_pool")}
        className="inline-flex min-h-9 items-center gap-2 border border-[var(--color-charcoal)] bg-[var(--color-dusty-rose)] px-3 text-xs font-semibold disabled:opacity-60">
        {scenario === "checkout_pool" ? <Loader2 size={14} className="animate-spin" aria-hidden="true" /> : <Flame size={14} aria-hidden="true" />}
        Checkout pool
      </button>
      <button type="button" disabled={scenario !== null} onClick={() => onSimulate("notification_retry")}
        className="inline-flex min-h-9 items-center gap-2 border border-[var(--color-charcoal)] bg-[var(--color-powder-blue)] px-3 text-xs font-semibold disabled:opacity-60">
        {scenario === "notification_retry" ? <Loader2 size={14} className="animate-spin" aria-hidden="true" /> : <Sparkles size={14} aria-hidden="true" />}
        Notification retries
      </button>
    </div>
  );
}
