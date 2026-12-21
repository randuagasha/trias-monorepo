import type { ReactNode } from "react";
import { IBM_Plex_Mono, IBM_Plex_Sans, IBM_Plex_Sans_Condensed } from "next/font/google";
import "./forensics.css";

const display = IBM_Plex_Sans_Condensed({
  subsets: ["latin"],
  weight: ["600", "700"],
  variable: "--forensics-display",
});

const sans = IBM_Plex_Sans({
  subsets: ["latin"],
  variable: "--forensics-sans",
});

const mono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--forensics-mono",
  preload: false,
});

export default function IncidentsLayout({ children }: { children: ReactNode }) {
  return (
    <div className={`forensics ${display.variable} ${sans.variable} ${mono.variable}`}>
      {children}
    </div>
  );
}
