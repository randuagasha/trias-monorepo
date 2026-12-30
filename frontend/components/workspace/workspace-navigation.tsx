"use client";

import { demoMode } from "@/lib/mode";
import { IBM_Plex_Mono, IBM_Plex_Sans } from "next/font/google";
import Link from "next/link";
import {
  Activity, AlertTriangle, BookOpen, ChevronDown, ClipboardCheck, FileClock, Layers,
  LogOut, Menu, Network, PanelLeftClose, PanelLeftOpen, RotateCcw, Server, Users, X,
} from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { roleLabel, type AuthUser } from "@/lib/auth";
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

const NAV_GROUPS = [
  {
    label: "Pemantauan",
    links: [
      { href: "/incidents", label: "Daftar Insiden", icon: AlertTriangle, exact: false },
      { href: "/incidents/approvals", label: "Persetujuan", icon: ClipboardCheck, exact: true },
      { href: "/status", label: "Status Publik", icon: Activity, exact: true },
    ],
  },
  {
    label: "Infrastruktur",
    links: [
      { href: "/team", label: "Tim & Project", icon: Users, exact: true },
      { href: "/services", label: "Layanan", icon: Server, exact: false },
      { href: "/topology", label: "Peta Layanan", icon: Network, exact: true },
    ],
  },
  {
    label: "Operasional",
    links: [
      { href: "/runbooks", label: "Runbook", icon: BookOpen, exact: false },
      { href: "/audit-logs", label: "Riwayat Aktivitas", icon: FileClock, exact: false },
    ],
  },
] as const;

const NAV_LINKS = NAV_GROUPS.flatMap(({ links }) => [...links]);

const MOBILE = "(width <= 45rem)";
const COMPACT_ONLY = "(width < 68rem)";
const TABLET = "(width < 80rem)";
const railEvents = new EventTarget();
let railPreference: boolean | null = null;

function subscribeRail(notify: () => void) {
  const queries = [MOBILE, COMPACT_ONLY, TABLET].map((query) => window.matchMedia(query));
  for (const query of queries) query.addEventListener("change", notify);
  railEvents.addEventListener("change", notify);
  return () => {
    for (const query of queries) query.removeEventListener("change", notify);
    railEvents.removeEventListener("change", notify);
  };
}

function getRailMode() {
  if (window.matchMedia(MOBILE).matches) return "drawer";
  if (window.matchMedia(COMPACT_ONLY).matches) return "tablet";
  return (railPreference ?? window.matchMedia(TABLET).matches) ? "compact" : "expanded";
}

function getServerRailMode() {
  return "auto" as const;
}

interface WorkspaceNavigationProps {
  pathname: string;
  user: AuthUser;
  isSigningOut: boolean;
  resetOpen: boolean;
  onRequestReset: (fromDrawer: boolean) => void;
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
  const mode = useSyncExternalStore<"auto" | "drawer" | "tablet" | "compact" | "expanded">(
    subscribeRail, getRailMode, getServerRailMode,
  );
  const mobile = mode === "drawer";
  const compact = mode === "compact";
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [contextOpen, setContextOpen] = useState(false);
  const drawer = useRef<HTMLDialogElement>(null);
  const drawerTrigger = useRef<HTMLButtonElement>(null);
  const context = useRef<HTMLDivElement>(null);
  const contextTrigger = useRef<HTMLButtonElement>(null);
  const resetTrigger = useRef<HTMLButtonElement>(null);
  const resetWasOpen = useRef(resetOpen);

  useEffect(() => {
    if (!mobile) drawer.current?.close();
  }, [mobile]);

  useEffect(() => {
    if (resetWasOpen.current && !resetOpen) {
      const trigger = drawer.current?.open || !mobile ? resetTrigger.current : drawerTrigger.current;
      trigger?.focus();
    }
    resetWasOpen.current = resetOpen;
  }, [mobile, resetOpen]);

  useEffect(() => {
    if (!contextOpen) return;

    const closeOutside = (event: PointerEvent) => {
      if (event.target instanceof Node && !context.current?.contains(event.target)) setContextOpen(false);
    };
    const closeOnEscape = (event: globalThis.KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      event.preventDefault();
      setContextOpen(false);
      contextTrigger.current?.focus();
    };
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [contextOpen]);

  const closeDrawer = () => {
    setContextOpen(false);
    if (drawer.current?.open) {
      drawer.current.close();
      drawerTrigger.current?.focus();
    }
    setDrawerOpen(false);
  };

  const initials = user.name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase();
  const collapseLabel = compact ? "Buka sidebar" : "Ciutkan sidebar";
  const CollapseIcon = compact ? PanelLeftOpen : PanelLeftClose;
  const activeHref = NAV_LINKS.find(({ href }) => pathname === href)?.href
    ?? NAV_LINKS.find(({ href, exact }) => !exact && pathname.startsWith(href + "/"))?.href;

  const rail = (
    <>
      <div className="workspace-rail-head">
        <div className="workspace-rail-brand-row">
          <Link href="/incidents" className="workspace-rail-brand" aria-label="TRIASE OPS — Daftar Insiden" onClick={closeDrawer}>
            <span className="workspace-rail-mark" aria-hidden="true">T</span>
            <span className="workspace-rail-wordmark workspace-rail-label">TRIASE <small>OPS</small></span>
            <span className="workspace-rail-tooltip" aria-hidden="true">TRIASE OPS</span>
          </Link>
          {mobile ? (
            <button className="workspace-rail-close" type="button" onClick={closeDrawer} aria-label="Tutup menu">
              <X size={19} aria-hidden="true" />
            </button>
          ) : mode !== "tablet" && (
            <button
              className="workspace-rail-collapse"
              type="button"
              aria-label={collapseLabel}
              onClick={() => {
                railPreference = !compact;
                setContextOpen(false);
                railEvents.dispatchEvent(new Event("change"));
              }}
            >
              <CollapseIcon size={18} aria-hidden="true" />
              <span className="workspace-rail-tooltip" aria-hidden="true">{collapseLabel}</span>
            </button>
          )}
        </div>

        <div className="workspace-rail-context" ref={context}>
          <button
            className="workspace-rail-context-trigger"
            ref={contextTrigger}
            type="button"
            aria-label={"Informasi project " + user.projectName}
            aria-expanded={contextOpen}
            aria-controls="workspace-installation"
            onClick={() => setContextOpen((open) => !open)}
          >
            <Layers size={17} aria-hidden="true" />
            <span className="workspace-rail-label"><small>Project</small><strong className="block truncate">{user.projectName}</strong></span>
            <ChevronDown className="workspace-rail-chevron" size={14} aria-hidden="true" />
            <span className="workspace-rail-tooltip" aria-hidden="true">{user.projectName}</span>
          </button>
          <div id="workspace-installation" className="workspace-rail-context-panel" hidden={!contextOpen}>
            <span>Project aktif</span>
            <strong className="wrap-anywhere">{user.projectName}</strong>
            <Link href="/team" className="mt-2 block text-sm underline" onClick={closeDrawer}>Lihat tim</Link>
          </div>
        </div>
      </div>

      <nav id="workspace-rail-destinations" className="workspace-rail-links" aria-label="Navigasi ruang kerja">
        {NAV_GROUPS.map(({ label, links }) => (
          <section key={label} className="workspace-rail-group" aria-label={label}>
            <h2 className="workspace-rail-heading">{label}</h2>
            {links.map(({ href, label, icon: Icon }) => (
              <Link
                key={href}
                href={href === "/status" ? "/status?projectId=" + user.projectId : href}
                className="workspace-rail-item"
                aria-current={activeHref === href ? "page" : undefined}
                aria-label={label}
                onClick={closeDrawer}
              >
                <Icon size={18} aria-hidden="true" />
                <span className="workspace-rail-label">{label}</span>
                <span className="workspace-rail-tooltip" aria-hidden="true">{label}</span>
              </Link>
            ))}
          </section>
        ))}
      </nav>

      <div className="workspace-rail-foot">
        <div className="workspace-rail-identity">
          <span className="workspace-rail-avatar" aria-hidden="true">{initials}</span>
          <span className="workspace-rail-label">
            <strong title={user.name}>{user.name}</strong>
            <small>{roleLabel(user.role)}</small>
            {mobile && <small className="workspace-rail-email">{user.email}</small>}
          </span>
        </div>

        {demoMode && user.hasManagedIntegrations && user.role === "TECH_LEAD" && (
          <button
            ref={resetTrigger}
            type="button"
            className="workspace-rail-item workspace-rail-reset"
            aria-label="Reset demo"
            aria-expanded={resetOpen}
            aria-controls={resetOpen ? "workspace-demo-confirmation" : undefined}
            onClick={() => {
              closeDrawer();
              onRequestReset(mobile);
            }}
          >
            <RotateCcw size={17} aria-hidden="true" />
            <span className="workspace-rail-label">Reset demo</span>
            <span className="workspace-rail-tooltip" aria-hidden="true">Reset demo</span>
          </button>
        )}
        <button
          type="button"
          className="workspace-rail-item"
          aria-label={isSigningOut ? "Keluar…" : "Keluar"}
          disabled={isSigningOut}
          onClick={onSignOut}
        >
          <LogOut size={17} aria-hidden="true" />
          <span className="workspace-rail-label">{isSigningOut ? "Keluar…" : "Keluar"}</span>
          <span className="workspace-rail-tooltip" aria-hidden="true">Keluar</span>
        </button>
      </div>
    </>
  );

  return (
    <div className={"workspace-frame " + sans.variable + " " + mono.variable} data-rail={mode}>
      <dialog
        ref={drawer}
        id="workspace-drawer"
        className="workspace-rail workspace-drawer"
        aria-label="Navigasi TRIASE"
        onClose={() => setDrawerOpen(false)}
        onCancel={(event) => {
          event.preventDefault();
          closeDrawer();
        }}
        onClick={(event) => {
          if (event.target === event.currentTarget) closeDrawer();
        }}
      >
        {mobile && <div className="workspace-drawer-body">{rail}</div>}
      </dialog>
      {!mobile && (
        <aside className="workspace-rail" aria-label="Menu samping TRIASE">{rail}</aside>
      )}

      <div className="workspace-frame-content">
        <header className="workspace-mobile-bar">
          <Link href="/incidents" className="workspace-rail-brand" aria-label="TRIASE OPS — Daftar Insiden">
            <span className="workspace-rail-mark" aria-hidden="true">T</span>
            <span className="workspace-rail-wordmark">TRIASE <small>OPS</small></span>
          </Link>
          <button
            type="button"
            ref={drawerTrigger}
            className="workspace-mobile-trigger"
            aria-controls="workspace-drawer"
            aria-expanded={mobile && drawerOpen}
            onClick={() => {
              drawer.current?.showModal();
              setDrawerOpen(true);
            }}
          >
            <Menu size={19} aria-hidden="true" />
            <span>Menu</span>
          </button>
        </header>

        {children}
      </div>
    </div>
  );
}
