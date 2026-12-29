import "./landing.css";
import { ScrollRevealMain } from "@/components/ui/scroll-reveal-main";
import { IBM_Plex_Mono, IBM_Plex_Sans, IBM_Plex_Sans_Condensed } from "next/font/google";
import { Navbar } from "@/components/navbar";
import { Footer } from "@/components/footer";
import { ApprovalSection } from "@/components/landing/approvalSection";
import { HeroSection } from "@/components/landing/heroSection";
import { FinalCtaSection } from "@/components/landing/finalCtaSection";
import { InvestigationSection } from "@/components/landing/investigationSection";
import { ProblemSection } from "@/components/landing/problemSection";
import { AgentTraceSection } from "@/components/landing/agentTraceSection";
import { InteractiveTopology } from "@/components/landing/interactiveTopology";
import { LandingScroll } from "@/components/landing/landing-scroll";

const plexDisplay = IBM_Plex_Sans_Condensed({
  subsets: ["latin"],
  weight: ["600", "700"],
  variable: "--font-plex-display",
  display: "swap",
});

const plexSans = IBM_Plex_Sans({
  subsets: ["latin"],
  variable: "--font-plex-sans",
  display: "swap",
});

const plexMono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-plex-mono",
  display: "swap",
  preload: false,
});

export default function Home() {
  return (
    <div className={`landing-page contents ${plexDisplay.variable} ${plexSans.variable} ${plexMono.variable}`}>
      <LandingScroll />
      <Navbar />
      <ScrollRevealMain pace="relaxed">
        <HeroSection />
        <InteractiveTopology />
        <ProblemSection />
        <InvestigationSection />
        <AgentTraceSection />
        <ApprovalSection />
        <FinalCtaSection />
      </ScrollRevealMain>
      <Footer />
    </div>
  );
}
