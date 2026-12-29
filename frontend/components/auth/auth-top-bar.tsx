import Link from "next/link";
import { ChevronRight } from "lucide-react";

interface AuthTopBarProps {
  actionLabel: string;
  actionHref: "/login" | "/register";
}

export function AuthTopBar({ actionLabel, actionHref }: AuthTopBarProps) {
  return (
    <header className="flex min-h-[72px] max-[520px]:min-h-[60px] items-center justify-between gap-4 border-b border-[rgba(52,58,54,0.18)] bg-[var(--color-paper)] px-[clamp(24px,4vw,48px)] max-[520px]:px-[18px]">
      <Link
        className="
        group 
        inline-flex 
        items-center 
        gap-[11px] 
        text-[var(--color-charcoal)] 
        no-underline"
        href="/"
        aria-label="Beranda TRIASE"
      >
        <span
          className="grid h-6 w-6 place-items-center border border-[var(--color-charcoal)] bg-[var(--color-sage)] font-mono text-[13px] font-extrabold leading-none text-[var(--color-charcoal)] shadow-[2px_2px_0_var(--color-charcoal)] transition-[transform,box-shadow] duration-[140ms] ease-out group-hover:-translate-x-px group-hover:-translate-y-px group-hover:shadow-[3px_3px_0_var(--color-charcoal)] motion-reduce:transition-none"
          aria-hidden="true"
        >
          T
        </span>
        <span className="font-sans text-[13px] font-extrabold uppercase leading-none tracking-[0.14em] text-[var(--color-charcoal)]">
          TRIASE
          <span className="ml-[2px] align-super font-mono text-[9px] font-semibold leading-none text-[var(--color-muted-on-light)]">
            ®
          </span>
        </span>
      </Link>

      <Link
        className="inline-flex items-center gap-[5px] border border-transparent px-[10px] py-2 max-[520px]:px-2 max-[520px]:py-[6px] text-[var(--color-charcoal)] transition-[border-color,background-color,box-shadow] duration-[140ms] ease-out hover:border-[var(--color-charcoal)] hover:bg-[var(--color-white)] hover:shadow-[2px_2px_0_var(--color-charcoal)] motion-reduce:transition-none"
        href={actionHref}
      >
        <span className="font-mono text-[11px] max-[520px]:text-[10px] font-semibold uppercase leading-none tracking-[0.08em] text-[var(--color-charcoal)]">
          {actionLabel}
        </span>
        <ChevronRight size={13} strokeWidth={2.2} aria-hidden="true" />
      </Link>
    </header>
  );
}
