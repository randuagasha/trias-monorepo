"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Suspense,
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  BookOpen,
  Check,
  FileClock,
  Home,
  Loader2,
  LogOut,
  Menu,
  RotateCcw,
  Server,
  Shield,
  Terminal,
  X,
} from "lucide-react";
import { api } from "@/lib/api-client";
import {
  extractApiError,
  getAuthHeaders,
  getAuthToken,
  getStoredUser,
  logoutActiveSession,
  verifyStoredSession,
  type AuthUser,
} from "@/lib/auth";

export interface WorkspaceContextValue {
  user: AuthUser;
  demoResetVersion: number;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export function useWorkspaceAuth(): WorkspaceContextValue {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) {
    throw new Error("useWorkspaceAuth hanya boleh dipakai di dalam WorkspaceShell.");
  }
  return ctx;
}

interface WorkspaceShellProps {
  children: ReactNode | ((context: WorkspaceContextValue) => ReactNode);
  onDemoReset?: () => void;
}

interface NoticeState {
  tone: "success" | "error";
  message: string;
}

const NAV_ITEMS = [
  { href: "/incidents", label: "Insiden", icon: AlertTriangle, exact: false },
  { href: "/services", label: "Layanan", icon: Server, exact: false },
  { href: "/runbooks", label: "Runbook", icon: BookOpen, exact: false },
  { href: "/audit-logs", label: "Audit Log", icon: FileClock, exact: false },
  { href: "/status", label: "Status Publik", icon: Activity, exact: true },
  { href: "/", label: "Beranda", icon: Home, exact: true },
] as const;

function WorkspaceLoadingScreen() {
  return (
    <div className="flex min-h-svh flex-col items-center justify-center bg-[var(--color-paper)] bg-[linear-gradient(rgba(52,58,54,0.04)_1px,transparent_1px),linear-gradient(90deg,rgba(52,58,54,0.04)_1px,transparent_1px)] bg-[size:48px_48px] px-6 text-[var(--color-charcoal)]">
      <div className="flex w-full max-w-sm flex-col gap-3 rounded-none border-2 border-[var(--color-charcoal)] bg-[var(--color-white)] p-6 shadow-[6px_6px_0_var(--color-charcoal)]">
        <div className="flex items-center gap-3">
          <span className="grid h-7 w-7 place-items-center rounded-none border border-[var(--color-charcoal)] bg-[var(--color-sage)] font-mono text-sm font-extrabold">
            T
          </span>
          <span className="font-mono text-[11px] font-bold uppercase tracking-[0.14em]">
            TRIASE // VERIFIKASI SESI
          </span>
        </div>
        <div className="flex items-center gap-2 font-mono text-xs text-[var(--color-muted-on-light)]">
          <Loader2 size={14} className="animate-spin" aria-hidden="true" />
          <span>Memeriksa kredensial operator aktif...</span>
        </div>
      </div>
    </div>
  );
}

function WorkspaceShellInner({ children, onDemoReset }: WorkspaceShellProps) {
  const pathname = usePathname();
  const router = useRouter();

  const [user, setUser] = useState<AuthUser | null>(null);
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [isResettingDemo, setIsResettingDemo] = useState(false);
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [notice, setNotice] = useState<NoticeState | null>(null);
  const [demoResetVersion, setDemoResetVersion] = useState(0);

  useEffect(() => {
    let active = true;

    async function checkSession() {
      const token = getAuthToken();
      if (!token) {
        if (active) {
          setIsCheckingAuth(false);
          router.replace("/login");
        }
        return;
      }

      const cachedUser = getStoredUser();
      if (cachedUser && active) {
        setUser(cachedUser);
      }

      const verifiedUser = await verifyStoredSession();
      if (!active) return;

      if (!verifiedUser) {
        setUser(null);
        setIsCheckingAuth(false);
        router.replace("/login");
        return;
      }

      setUser(verifiedUser);
      setIsCheckingAuth(false);
    }

    checkSession();
    return () => {
      active = false;
    };
  }, [router]);

  const handleResetDemo = async () => {
    if (isResettingDemo) return;
    setIsResettingDemo(true);
    setNotice(null);

    try {
      const response = await api.api.demo.reset.post(undefined, {
        headers: getAuthHeaders(),
      });

      if (response.error) {
        setNotice({
          tone: "error",
          message: extractApiError(response.error, "Gagal mereset data demo."),
        });
        return;
      }

      setConfirmResetOpen(false);
      setDemoResetVersion((prev) => prev + 1);
      onDemoReset?.();
      setNotice({
        tone: "success",
        message: "Data demo sintetis berhasil direset ke kondisi awal.",
      });
    } catch {
      setNotice({
        tone: "error",
        message: "Tidak dapat terhubung ke server untuk mereset data demo.",
      });
    } finally {
      setIsResettingDemo(false);
    }
  };

  const handleSignOut = async () => {
    if (isSigningOut) return;
    setIsSigningOut(true);
    try {
      await logoutActiveSession();
      router.push("/login");
    } finally {
      setIsSigningOut(false);
    }
  };

  if (isCheckingAuth || !user) {
    return <WorkspaceLoadingScreen />;
  }

  const contextValue: WorkspaceContextValue = { user, demoResetVersion };

  return (
    <WorkspaceContext.Provider value={contextValue}>
      <div className="flex min-h-svh flex-col bg-[var(--color-paper)] bg-[linear-gradient(rgba(52,58,54,0.04)_1px,transparent_1px),linear-gradient(90deg,rgba(52,58,54,0.04)_1px,transparent_1px)] bg-[size:48px_48px] text-[var(--color-charcoal)]">
        <header className="sticky top-0 z-40 border-b-2 border-[var(--color-charcoal)] bg-[var(--color-paper)]">
          <div className="mx-auto flex min-h-[68px] max-w-[1440px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
            <div className="flex items-center gap-5">
              <Link
                href="/incidents"
                className="group inline-flex items-center gap-2.5 text-[var(--color-charcoal)] no-underline"
              >
                <span
                  className="grid h-7 w-7 place-items-center rounded-none border border-[var(--color-charcoal)] bg-[var(--color-sage)] font-mono text-sm font-extrabold leading-none shadow-[2px_2px_0_var(--color-charcoal)] transition-[transform,box-shadow] duration-120 ease-out group-hover:-translate-x-px group-hover:-translate-y-px group-hover:shadow-[3px_3px_0_var(--color-charcoal)] motion-reduce:transition-none"
                  aria-hidden="true"
                >
                  T
                </span>
                <span className="font-sans text-sm font-extrabold uppercase tracking-[0.14em]">
                  TRIASE
                  <span className="ml-0.5 align-super font-mono text-[9px] font-semibold text-[var(--color-muted-on-light)]">
                    OPS
                  </span>
                </span>
              </Link>

              <nav
                aria-label="Navigasi workspace"
                className="hidden items-center gap-1.5 lg:flex"
              >
                {NAV_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const isActive = item.exact
                    ? pathname === item.href
                    : pathname === item.href || pathname.startsWith(`${item.href}/`);

                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className={`inline-flex min-h-9 items-center gap-1.5 rounded-none border px-2.5 font-mono text-[10px] font-bold uppercase tracking-[0.1em] no-underline transition-[transform,box-shadow,background-color] duration-120 ease-out motion-reduce:transition-none ${
                        isActive
                          ? "border-[var(--color-charcoal)] bg-[var(--color-sage)] text-[var(--color-charcoal)] shadow-[2px_2px_0_var(--color-charcoal)]"
                          : "border-transparent text-[var(--color-charcoal)] hover:border-[var(--color-charcoal)] hover:bg-[var(--color-white)] hover:shadow-[2px_2px_0_var(--color-charcoal)]"
                      }`}
                    >
                      <Icon size={13} strokeWidth={2} aria-hidden="true" />
                      <span>{item.label}</span>
                    </Link>
                  );
                })}
              </nav>
            </div>

            <div className="flex items-center gap-2">
              <div className="hidden items-center gap-2 rounded-none border border-[var(--color-charcoal)] bg-[var(--color-white)] px-2.5 py-1.5 shadow-[2px_2px_0_var(--color-charcoal)] sm:flex">
                <span
                  className={`inline-flex items-center gap-1 rounded-none border border-[var(--color-charcoal)] px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-[0.08em] ${
                    user.role === "TECH_LEAD"
                      ? "bg-[var(--color-sage)]"
                      : "bg-[var(--color-powder-blue)]"
                  }`}
                >
                  {user.role === "TECH_LEAD" ? (
                    <Shield size={10} strokeWidth={2.2} aria-hidden="true" />
                  ) : (
                    <Terminal size={10} strokeWidth={2.2} aria-hidden="true" />
                  )}
                  <span>{user.role}</span>
                </span>
                <span className="max-w-[140px] truncate font-mono text-[10px] font-semibold">
                  {user.name}
                </span>
              </div>

              {user.role === "TECH_LEAD" && (
                <button
                  type="button"
                  onClick={() => {
                    setConfirmResetOpen((prev) => !prev);
                    setNotice(null);
                  }}
                  className="hidden min-h-9 cursor-pointer items-center gap-1.5 rounded-none border border-[var(--color-charcoal)] bg-[var(--color-paper)] px-2.5 font-mono text-[10px] font-bold uppercase tracking-[0.08em] shadow-[2px_2px_0_var(--color-charcoal)] transition-[transform,box-shadow,background-color] duration-120 ease-out hover:-translate-x-px hover:-translate-y-px hover:bg-[var(--color-dusty-rose)] hover:shadow-[3px_3px_0_var(--color-charcoal)] motion-reduce:transition-none md:inline-flex"
                >
                  <RotateCcw size={12} strokeWidth={2.2} aria-hidden="true" />
                  <span>Reset Demo</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleSignOut}
                disabled={isSigningOut}
                className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-none border border-[var(--color-charcoal)] bg-[var(--color-charcoal)] px-2.5 font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[var(--color-paper)] shadow-[2px_2px_0_var(--color-powder-blue)] transition-[transform,box-shadow,background-color] duration-120 ease-out hover:-translate-x-px hover:-translate-y-px hover:bg-[var(--color-powder-blue)] hover:text-[var(--color-charcoal)] hover:shadow-[3px_3px_0_var(--color-charcoal)] disabled:cursor-wait disabled:opacity-65 motion-reduce:transition-none"
              >
                <LogOut size={12} strokeWidth={2.2} aria-hidden="true" />
                <span className="hidden sm:inline">
                  {isSigningOut ? "Keluar..." : "Sign Out"}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setMobileNavOpen((prev) => !prev)}
                aria-label="Toggle navigasi"
                aria-expanded={mobileNavOpen}
                className="grid h-9 w-9 cursor-pointer place-items-center rounded-none border border-[var(--color-charcoal)] bg-[var(--color-white)] shadow-[2px_2px_0_var(--color-charcoal)] lg:hidden"
              >
                {mobileNavOpen ? <X size={16} /> : <Menu size={16} />}
              </button>
            </div>
          </div>

          {mobileNavOpen && (
            <div className="border-t border-[var(--color-charcoal)] bg-[var(--color-white)] px-4 py-3 lg:hidden">
              <div className="mb-3 flex items-center justify-between gap-2 border-b border-[var(--color-soft-gray)] pb-2.5">
                <div className="font-mono text-[11px]">
                  <strong className="block">{user.name}</strong>
                  <span className="text-[10px] text-[var(--color-muted-on-light)]">
                    {user.email}
                  </span>
                </div>
                <span
                  className={`inline-flex items-center gap-1 rounded-none border border-[var(--color-charcoal)] px-2 py-0.5 font-mono text-[9px] font-bold uppercase ${
                    user.role === "TECH_LEAD"
                      ? "bg-[var(--color-sage)]"
                      : "bg-[var(--color-powder-blue)]"
                  }`}
                >
                  {user.role}
                </span>
              </div>
              <nav className="grid grid-cols-2 gap-2" aria-label="Navigasi mobile">
                {NAV_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const isActive = item.exact
                    ? pathname === item.href
                    : pathname === item.href || pathname.startsWith(`${item.href}/`);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setMobileNavOpen(false)}
                      className={`inline-flex min-h-9 items-center gap-2 rounded-none border border-[var(--color-charcoal)] px-2.5 font-mono text-[10px] font-bold uppercase tracking-[0.08em] no-underline ${
                        isActive ? "bg-[var(--color-sage)]" : "bg-[var(--color-paper)]"
                      }`}
                    >
                      <Icon size={13} aria-hidden="true" />
                      <span>{item.label}</span>
                    </Link>
                  );
                })}
              </nav>
              {user.role === "TECH_LEAD" && (
                <button
                  type="button"
                  onClick={() => {
                    setConfirmResetOpen(true);
                    setMobileNavOpen(false);
                  }}
                  className="mt-2.5 inline-flex min-h-9 w-full cursor-pointer items-center justify-center gap-1.5 rounded-none border border-[var(--color-charcoal)] bg-[var(--color-dusty-rose)] px-3 font-mono text-[10px] font-bold uppercase tracking-[0.08em]"
                >
                  <RotateCcw size={12} aria-hidden="true" />
                  <span>Reset Demo Data</span>
                </button>
              )}
            </div>
          )}

          {confirmResetOpen && user.role === "TECH_LEAD" && (
            <div
              className="border-t border-[var(--color-charcoal)] bg-[var(--color-dusty-rose)]"
              role="region"
              aria-label="Konfirmasi reset data demo"
            >
              <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-2.5 sm:px-6 lg:px-8">
                <div className="flex items-center gap-2 font-mono text-[11px] font-semibold">
                  <AlertCircle size={15} strokeWidth={2.2} aria-hidden="true" />
                  <span>
                    Konfirmasi Reset Demo: seluruh insiden, trace agen, approval, dan status layanan akan dikembalikan ke data awal sintetis.
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={isResettingDemo}
                    onClick={handleResetDemo}
                    className="inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-none border border-[var(--color-charcoal)] bg-[var(--color-charcoal)] px-3 font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[var(--color-paper)] shadow-[2px_2px_0_var(--color-paper)] disabled:cursor-wait disabled:opacity-65"
                  >
                    {isResettingDemo ? (
                      <Loader2 size={12} className="animate-spin" aria-hidden="true" />
                    ) : (
                      <RotateCcw size={12} aria-hidden="true" />
                    )}
                    <span>{isResettingDemo ? "Mereset..." : "Ya, Reset Sekarang"}</span>
                  </button>
                  <button
                    type="button"
                    disabled={isResettingDemo}
                    onClick={() => setConfirmResetOpen(false)}
                    className="inline-flex min-h-8 cursor-pointer items-center rounded-none border border-[var(--color-charcoal)] bg-[var(--color-paper)] px-3 font-mono text-[10px] font-bold uppercase tracking-[0.08em]"
                  >
                    Batal
                  </button>
                </div>
              </div>
            </div>
          )}

          {notice && (
            <div
              className={`border-t border-[var(--color-charcoal)] ${
                notice.tone === "success"
                  ? "bg-[var(--color-sage)]"
                  : "bg-[var(--color-dusty-rose)]"
              }`}
              role={notice.tone === "error" ? "alert" : "status"}
            >
              <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-3 px-4 py-2 sm:px-6 lg:px-8">
                <div className="flex items-center gap-2 font-mono text-[11px] font-semibold">
                  {notice.tone === "success" ? (
                    <Check size={14} strokeWidth={2.5} aria-hidden="true" />
                  ) : (
                    <AlertCircle size={14} strokeWidth={2.2} aria-hidden="true" />
                  )}
                  <span>{notice.message}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setNotice(null)}
                  aria-label="Tutup notifikasi"
                  className="grid h-6 w-6 cursor-pointer place-items-center rounded-none border border-[var(--color-charcoal)] bg-[var(--color-paper)]"
                >
                  <X size={12} />
                </button>
              </div>
            </div>
          )}
        </header>

        <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          {typeof children === "function" ? children(contextValue) : children}
        </main>

        <footer className="border-t border-[rgba(52,58,54,0.2)] bg-[var(--color-paper)]">
          <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2 px-4 py-3 font-mono text-[9px] font-semibold uppercase tracking-[0.12em] text-[var(--color-muted-on-light)] sm:px-6 lg:px-8">
            <span>TRIASE // WORKSPACE OPERASIONAL</span>
            <span>HUMAN-IN-THE-LOOP AUTHORITY GATE</span>
          </div>
        </footer>
      </div>
    </WorkspaceContext.Provider>
  );
}

export function WorkspaceShell(props: WorkspaceShellProps) {
  return (
    <Suspense fallback={<WorkspaceLoadingScreen />}>
      <WorkspaceShellInner {...props} />
    </Suspense>
  );
}
