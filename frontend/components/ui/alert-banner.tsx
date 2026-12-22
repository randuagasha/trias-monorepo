import { AlertCircle, CheckCircle2 } from "lucide-react";
import type { ReactNode } from "react";

export function AlertBanner({
  tone = "error",
  children,
  action,
}: {
  tone?: "error" | "success";
  children: ReactNode;
  action?: ReactNode;
}) {
  const Icon = tone === "error" ? AlertCircle : CheckCircle2;

  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={`flex min-w-0 flex-wrap items-center justify-between gap-3 border border-[var(--color-charcoal)]/30 px-4 py-3 text-sm ${
        tone === "error" ? "bg-[var(--color-dusty-rose)]/45" : "bg-[var(--color-sage)]/65"
      }`}
    >
      <div className="flex min-w-0 items-start gap-2">
        <Icon size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
        <div className="min-w-0 wrap-anywhere">{children}</div>
      </div>
      {action}
    </div>
  );
}
