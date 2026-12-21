import type { ReactNode } from "react";
import { IBM_Plex_Mono, IBM_Plex_Sans, IBM_Plex_Sans_Condensed } from "next/font/google";
import "./service-atlas.css";

const display = IBM_Plex_Sans_Condensed({
  subsets: ["latin"],
  weight: ["600", "700"],
  variable: "--atlas-plex-display",
});

const sans = IBM_Plex_Sans({
  subsets: ["latin"],
  variable: "--atlas-plex-sans",
});

const mono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--atlas-plex-mono",
  preload: false,
});

export default function ServicesLayout({ children }: { children: ReactNode }) {
  return <div className={`${display.variable} ${sans.variable} ${mono.variable}`}>{children}</div>;
}
