import "./landing.css";
import { Navbar } from "@/components/navbar";
import { Footer } from "@/components/footer";
import { ApprovalSection } from "@/components/landing/approvalSection";
import { HeroSection } from "@/components/landing/heroSection";
import { FinalCtaSection } from "@/components/landing/finalCtaSection";
import { InvestigationSection } from "@/components/landing/investigationSection";
import { ProblemSection } from "@/components/landing/problemSection";
import { AgentTraceSection } from "@/components/landing/agentTraceSection";
import { InteractiveTopology } from "@/components/landing/interactiveTopology";

export default function Home() {
  return (
    <div className="landing-page contents">
      <Navbar />
      <main>
        <HeroSection />
        <InteractiveTopology />
        <ProblemSection />
        <InvestigationSection />
        <AgentTraceSection />
        <ApprovalSection />
        <FinalCtaSection />
      </main>
      <Footer />
    </div>
  );
}
