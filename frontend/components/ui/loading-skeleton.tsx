export function LoadingSkeleton({
  count = 3,
  label = "Loading",
}: {
  count?: number;
  label?: string;
}) {
  return (
    <div role="status" aria-label={label} className="grid gap-3">
      {Array.from({ length: count }, (_, index) => (
        <div
          key={index}
          aria-hidden="true"
          className="grid gap-3 border border-[var(--color-charcoal)]/30 bg-white p-4 motion-safe:animate-pulse"
        >
          <span className="h-3 w-2/5 bg-[var(--color-soft-gray)]" />
          <span className="h-2 w-3/5 bg-[var(--color-soft-gray)]" />
        </div>
      ))}
    </div>
  );
}
