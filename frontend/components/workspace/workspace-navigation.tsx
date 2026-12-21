"use client";

import { IBM_Plex_Mono, IBM_Plex_Sans } from "next/font/google";
import Link from "next/link";
import { LogOut, Menu, RotateCcw, X } from "lucide-react";
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import type { AuthUser } from "@/lib/auth";
import "./workspace-navigation.css";

const sans = IBM_Plex_Sans({
  subsets: ["latin"],
  variable: "--workspace-nav-sans",
});

const mono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: "500",
  variable: "--workspace-nav-mono",
  preload: false,
});

const NAV_ITEMS = [
  { href: "/incidents", label: "Incidents", exact: false },
  { href: "/services", label: "Services", exact: false },
  { href: "/runbooks", label: "Runbooks", exact: false },
  { href: "/audit-logs", label: "Audit Logs", exact: false },
  { href: "/status", label: "Public Status", exact: true },
] as const;

interface WorkspaceNavigationProps {
  pathname: string;
  user: AuthUser;
  isSigningOut: boolean;
  resetOpen: boolean;
  onRequestReset: (fromMenu: boolean) => void;
  onSignOut: () => void;
  children: ReactNode;
}

export function WorkspaceNavigation({
  pathname,
  user,
  isSigningOut,
  resetOpen,
  onRequestReset,
  onSignOut,
  children,
}: WorkspaceNavigationProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuTrigger = useRef<HTMLButtonElement>(null);
  const resetTrigger = useRef<HTMLButtonElement>(null);
  const resetWasOpen = useRef(resetOpen);

  useEffect(() => {
    if (resetWasOpen.current && !resetOpen) {
      const trigger = resetTrigger.current?.offsetWidth ? resetTrigger.current : menuTrigger.current;
      trigger?.focus();
    }
    resetWasOpen.current = resetOpen;
  }, [resetOpen]);

  const closeMenu = () => setMenuOpen(false);

  const handleEscape = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key !== "Escape" || !menuOpen || !menuTrigger.current?.offsetWidth) return;
    event.preventDefault();
    closeMenu();
    menuTrigger.current.focus();
  };

  return (
    <header
      className={`workspace-command ${sans.variable} ${mono.variable}`}
      onKeyDown={handleEscape}
    >
      <div className="workspace-command-bar">
        <Link href="/incidents" className="workspace-command-brand" aria-label="TRIASE OPS — Incidents" onClick={closeMenu}>
          <span className="workspace-command-mark" aria-hidden="true">T</span>
          <span>TRIASE <small>OPS</small></span>
        </Link>

        <button
          ref={menuTrigger}
          type="button"
          className="workspace-command-toggle"
          aria-controls="workspace-command-menu"
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((open) => !open)}
        >
          <span>Menu</span>
          {menuOpen ? <X size={18} aria-hidden="true" /> : <Menu size={18} aria-hidden="true" />}
        </button>

        <div id="workspace-command-menu" className="workspace-command-menu" data-open={menuOpen}>
          <nav className="workspace-command-links" aria-label="Navigasi workspace">
            {NAV_ITEMS.map(({ href, label, exact }) => {
              const active = pathname === href || (!exact && pathname.startsWith(`${href}/`));

              return (
                <Link key={href} href={href} onClick={closeMenu} aria-current={active ? "page" : undefined}>
                  {label}
                </Link>
              );
            })}
          </nav>

          <div className="workspace-command-utilities">
            <div className="workspace-command-identity">
              <strong title={user.name}>{user.name}</strong>
              <span className="workspace-command-role">{user.role}</span>
              <span className="workspace-command-email">{user.email}</span>
            </div>

            <div className="workspace-command-actions" role="group" aria-label="Utilitas workspace">
              <Link href="/" onClick={closeMenu} aria-current={pathname === "/" ? "page" : undefined}>Home</Link>
              {user.role === "TECH_LEAD" && (
                <button
                  ref={resetTrigger}
                  type="button"
                  aria-expanded={resetOpen}
                  aria-controls={resetOpen ? "workspace-demo-confirmation" : undefined}
                  onClick={() => {
                    const fromMenu = menuOpen && Boolean(menuTrigger.current?.offsetWidth);
                    closeMenu();
                    onRequestReset(fromMenu);
                  }}
                >
                  <RotateCcw size={14} aria-hidden="true" />
                  <span>Reset Demo</span>
                </button>
              )}
              <button type="button" onClick={onSignOut} disabled={isSigningOut}>
                <LogOut size={14} aria-hidden="true" />
                <span>{isSigningOut ? "Signing out…" : "Sign Out"}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
      {children}
    </header>
  );
}
