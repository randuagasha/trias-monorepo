import Link from "next/link";
import { ArrowUpRight } from "lucide-react";

export function Footer() {
  return (
    <footer className="site-footer">
      <Link className="footer-wordmark" href="/" aria-label="TRIASE home">
        TRIASE<span>®</span>
      </Link>
      <p>Evidence first. Human authority always.</p>
      <nav aria-label="Footer navigation">
        <a href="#system">System map</a>
        <a href="#sequence">Investigation</a>
        <a href="#trace">Agent trace</a>
        <Link href="/status">
          Status <ArrowUpRight size={12} />
        </Link>
        <Link href="/login">
          Enter system <ArrowUpRight size={12} />
        </Link>
      </nav>
      <span className="footer-legal">© 2026 TRIASE / ENGINEERING FOR THE MOMENT AFTER.</span>
    </footer>
  );
}
