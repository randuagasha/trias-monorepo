import { demoMode } from "@/lib/mode";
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
        {demoMode ? (
          <>
            <InteractiveTopology />
            <ProblemSection />
            <InvestigationSection />
            <AgentTraceSection />
            <ApprovalSection />
          </>
        ) : (
          <section className="failure-section" id="sequence" aria-labelledby="workflow-title">
            <div className="problem-topline">
              <span>01 / CARA KERJA</span>
              <span>CHECKOUT API</span>
            </div>
            <div className="problem-layout">
              <div className="problem-heading">
                <p className="eyebrow">TRIASE SANDBOX SHOP</p>
                <h2 id="workflow-title">CHECKOUT<br /><em>GAGAL?</em></h2>
              </div>
              <div className="problem-reading">
                <p className="problem-lead">
                  Saat total diskon melebihi harga pesanan, checkout bisa gagal. Begini cara tim menanganinya.
                </p>
                <div className="problem-signals">
                  {[
                    ["Webhook", "Toko mengirim error dan stack trace ke TRIASE."],
                    ["Investigasi", "Tim meninjau perhitungan harga dan perubahan kode terkait."],
                    ["Persetujuan", "Jika GitHub tersedia, TRIASE bisa membuat Draft PR setelah Tech Lead menyetujui perbaikannya."],
                    ["Pemulihan", "Tim memeriksa hasil tes dan mencoba kembali perhitungan diskon sebelum menutup insiden."],
                  ].map(([title, description], index) => (
                    <article className="problem-signal" key={title}>
                      <span className="problem-signal-index">0{index + 1}</span>
                      <div><small>{title}</small><strong>{description}</strong></div>
                    </article>
                  ))}
                </div>
              </div>
            </div>
          </section>
        )}
        <FinalCtaSection />
      </ScrollRevealMain>
      <Footer />
    </div>
  );
}
