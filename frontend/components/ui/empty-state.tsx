import type { ReactNode } from "react";

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="border border-[var(--color-charcoal)]/30 bg-white p-6 text-center sm:p-8">
      <p className="text-sm font-semibold">{title}</p>
      {children && <div className="mt-1 text-sm text-[var(--color-muted-on-light)]">{children}</div>}
    </div>
  );
}
