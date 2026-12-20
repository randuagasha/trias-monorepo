import type { ReactNode } from "react";

export function PageHeader({ title, description, children }: {
  title: string;
  description?: string;
  children?: ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--color-charcoal)]/30 pb-4">
      <div className="min-w-0">
        <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">{title}</h1>
        {description && <p className="mt-1 text-sm text-[var(--color-muted-on-light)]">{description}</p>}
      </div>
      {children}
    </header>
  );
}
