"use client";

import Link from "next/link";
import { Menu, X } from "lucide-react";
import { useEffect, useState } from "react";

const links = [
  { label: "The system", href: "#system" },
  { label: "Investigation", href: "#sequence" },
  { label: "Agent trace", href: "#trace" },
  { label: "Human approval", href: "#approval" },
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
      <Link className="wordmark" href="/" aria-label="TRIASE home">
        <span className="wordmark-symbol" aria-hidden="true">
          T
        </span>
        <span>
          TRIASE<span className="wordmark-period">®</span>
        </span>
      </Link>
      <nav className={`main-nav${open ? " is-open" : ""}`} aria-label="Main navigation">
        {links.map((link) => (
          <a href={link.href} key={link.href} onClick={() => setOpen(false)}>
            {link.label}
          </a>
        ))}
        <Link className="nav-mobile-cta" href="/login">
          Enter the system <span>↗</span>
        </Link>
      </nav>
      <Link className="nav-cta" href="/login">
        Enter the system <span>↗</span>
      </Link>
      <button
        className="menu-toggle"
        type="button"
        aria-label={open ? "Close menu" : "Open menu"}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        {open ? <X size={20} /> : <Menu size={20} />}
      </button>
    </header>
  );
}
