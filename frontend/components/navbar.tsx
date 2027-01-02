"use client";

import { demoMode } from "@/lib/mode";
import Link from "next/link";
import { BrandMark } from "@/components/brand-mark";
import { Menu, X } from "lucide-react";
import { useEffect, useState } from "react";

const links = demoMode ? [
  { label: "Peta layanan", href: "#system" },
  { label: "Investigasi", href: "#sequence" },
  { label: "Langkah AI", href: "#trace" },
  { label: "Persetujuan", href: "#approval" },
] : [
  { label: "Cara kerja", href: "#sequence" },
  { label: "Status layanan", href: "/status" },
];

export function Navbar() {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const updateScroll = () => setScrolled(window.scrollY > 24);
    updateScroll();
    window.addEventListener("scroll", updateScroll, { passive: true });
    return () => window.removeEventListener("scroll", updateScroll);
  }, []);

  return (
    <header className={`site-header${scrolled ? " is-scrolled" : ""}`}>
      <Link className="wordmark" href="/" aria-label="Beranda TRIASE">
        <BrandMark className="wordmark-mark" />
        <span>
          TRIASE<span className="wordmark-period">®</span>
        </span>
      </Link>
      <nav className={`main-nav${open ? " is-open" : ""}`} aria-label="Navigasi utama">
        {links.map((link) => (
          <a href={link.href} key={link.href} onClick={() => setOpen(false)}>
            {link.label}
          </a>
        ))}
        <Link className="nav-mobile-cta" href="/login">
          Masuk <span aria-hidden="true">↗</span>
        </Link>
      </nav>
      <Link className="nav-cta" href="/login">
        Masuk <span aria-hidden="true">↗</span>
      </Link>
      <button
        className="menu-toggle"
        type="button"
        aria-label={open ? "Tutup menu" : "Buka menu"}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        {open ? <X size={20} /> : <Menu size={20} />}
      </button>
    </header>
  );
}
