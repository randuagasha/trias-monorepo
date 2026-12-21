import type { ReactNode } from "react";
import { IBM_Plex_Sans_Condensed } from "next/font/google";
import "./topology.css";

const display = IBM_Plex_Sans_Condensed({
  subsets: ["latin"],
  weight: ["600", "700"],
  variable: "--topology-display",
});

export default function TopologyLayout({ children }: { children: ReactNode }) {
  return <div className={`topology-scope ${display.variable}`}>{children}</div>;
}
