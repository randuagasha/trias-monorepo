import Link from "next/link";
import { ChevronRight } from "lucide-react";

interface AuthTopBarProps {
  actionLabel: string;
  actionHref: "/login" | "/register";
}

export function AuthTopBar({ actionLabel, actionHref }: AuthTopBarProps) {
  return (
    <header className="auth-topbar">
      <Link className="auth-brand" href="/" aria-label="TRIASE home">
        <span className="auth-brand-symbol" aria-hidden="true">
          T
        </span>
        <span className="auth-brand-text">
          TRIASE<span className="auth-brand-mark">®</span>
        </span>
      </Link>
      <Link className="auth-switch-link" href={actionHref}>
        <span>{actionLabel}</span>
        <ChevronRight size={13} strokeWidth={2.2} aria-hidden="true" />
      </Link>
    </header>
  );
}
