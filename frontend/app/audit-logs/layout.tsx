import type { ReactNode } from "react";
import { IBM_Plex_Sans_Condensed } from "next/font/google";
import "./audit-ledger.css";

const display = IBM_Plex_Sans_Condensed({
  subsets: ["latin"],
  weight: ["600", "700"],
  variable: "--ledger-display",
});

export default function AuditLogsLayout({ children }: { children: ReactNode }) {
  return <div className={`ledger-scope ${display.variable}`}>{children}</div>;
}
