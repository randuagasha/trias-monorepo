import { demoMode } from "@/lib/mode";
import Link from "next/link";
import { BrandMark } from "@/components/brand-mark";
import { ArrowUpRight } from "lucide-react";

export function Footer() {
  return (
    <footer className="site-footer">
      <Link className="footer-wordmark" href="/" aria-label="Beranda TRIASE">
        <BrandMark size={24} className="footer-brand-mark" />
        <span className="footer-brand-name">TRIASE<sup>®</sup></span>
      </Link>
      <p>Tim Anda memegang kendali atas setiap tindakan.</p>
      <nav aria-label="Navigasi bawah">
        {demoMode && <a href="#system">Peta layanan</a>}
        <a href="#sequence">{demoMode ? "Investigasi" : "Cara kerja"}</a>
        {demoMode && <a href="#trace">Langkah AI</a>}
        <Link href="/status">
          Status <ArrowUpRight size={12} />
        </Link>
        <Link href="/login">
          Masuk <ArrowUpRight size={12} />
        </Link>
      </nav>
      <span className="footer-legal">© 2026 TRIASE</span>
    </footer>
  );
}
