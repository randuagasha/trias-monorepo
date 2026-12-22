import type { ReactNode } from "react";
import { IBM_Plex_Sans_Condensed } from "next/font/google";
import "./runbooks.css";

const display = IBM_Plex_Sans_Condensed({
  subsets: ["latin"],
  weight: ["600", "700"],
  variable: "--playbook-display",
});

export default function RunbooksLayout({ children }: { children: ReactNode }) {
  return <div className={`playbooks-scope ${display.variable}`}>{children}</div>;
}
