"use client";

import { demoMode } from "@/lib/mode";
import { usePathname, useRouter } from "next/navigation";
import {
  Suspense,
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { AlertCircle, Check, Loader2, RotateCcw, X } from "lucide-react";
import { ScrollRevealMain } from "@/components/ui/scroll-reveal-main";
import { WorkspaceNavigation } from "./workspace-navigation";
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
    throw new Error("useWorkspaceAuth must be used inside WorkspaceShell.");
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

function WorkspaceLoadingScreen() {
  return (
    <div
      className={
        "flex min-h-svh flex-col items-center justify-center " +
        "bg-[var(--color-paper)] " +
        "bg-[linear-gradient(rgba(52,58,54,0.04)_1px,transparent_1px),linear-gradient(90deg,rgba(52,58,54,0.04)_1px,transparent_1px)] " +
        "bg-[size:48px_48px] px-6 text-[var(--color-charcoal)]"
      }
    >
      <div className="flex w-full max-w-sm flex-col gap-3 rounded-none border border-[var(--color-charcoal)] bg-[var(--color-white)] p-6">
        <div className="flex items-center gap-3">
          <span className="grid h-7 w-7 place-items-center rounded-none border border-[var(--color-charcoal)] bg-[var(--color-sage)] font-mono text-sm font-extrabold">
            T
          </span>
          <span className="font-mono text-sm font-bold uppercase tracking-[0.14em]">
            TRIASE // SESI
          </span>
        </div>
        <div className="flex items-center gap-2 font-mono text-sm text-[var(--color-muted-on-light)]">
          <Loader2 size={14} className="animate-spin" aria-hidden="true" />
          <span>Memeriksa sesi Anda…</span>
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

  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [isResettingDemo, setIsResettingDemo] = useState(false);
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [notice, setNotice] = useState<NoticeState | null>(null);
  const [demoResetVersion, setDemoResetVersion] = useState(0);
  const resetConfirmation = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (confirmResetOpen) resetConfirmation.current?.focus();
  }, [confirmResetOpen]);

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
          message: extractApiError(response.error, "Data demo gagal diatur ulang."),
        });
        return;
      }

      setConfirmResetOpen(false);
      setDemoResetVersion((prev) => prev + 1);
      onDemoReset?.();
      setNotice({
        tone: "success",
        message: "Data demo berhasil diatur ulang.",
      });
    } catch {
      setNotice({
        tone: "error",
        message: "Server tidak dapat dihubungi untuk reset demo.",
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
      <div
        className={
          "workspace-shell flex min-h-svh flex-col bg-[var(--color-paper)] " +
          "bg-[linear-gradient(rgba(52,58,54,0.04)_1px,transparent_1px),linear-gradient(90deg,rgba(52,58,54,0.04)_1px,transparent_1px)] " +
          "bg-[size:48px_48px] text-[var(--color-charcoal)]"
        }
      >
        <WorkspaceNavigation
          pathname={pathname}
          user={user}
          isSigningOut={isSigningOut}
          resetOpen={confirmResetOpen}
          onRequestReset={(fromMenu) => {
            if (fromMenu) {
              setConfirmResetOpen(true);
            } else {
              setConfirmResetOpen((prev) => !prev);
              setNotice(null);
            }
          }}
          onSignOut={handleSignOut}
        >
          {demoMode && confirmResetOpen && user.role === "TECH_LEAD" && (
            <div
              ref={resetConfirmation}
              id="workspace-demo-confirmation"
              className="workspace-command-confirmation"
              tabIndex={-1}
              role="region"
              aria-label="Konfirmasi pengaturan ulang demo"
            >
              <div className="workspace-command-feedback">
                <div className="workspace-command-feedback-copy">
                  <AlertCircle size={15} strokeWidth={2.2} aria-hidden="true" />
                  <span>
                    Insiden, riwayat investigasi, persetujuan, dan status layanan akan kembali ke kondisi awal demo.
                  </span>
                </div>
                <div className="workspace-command-actions">
                  <button
                    type="button"
                    disabled={isResettingDemo}
                    onClick={handleResetDemo}
                    className="workspace-command-confirm"
                  >
                    {isResettingDemo ? (
                      <Loader2 size={12} className="animate-spin" aria-hidden="true" />
                    ) : (
                      <RotateCcw size={12} aria-hidden="true" />
                    )}
                    <span>{isResettingDemo ? "Mengatur ulang…" : "Reset demo"}</span>
                  </button>
                  <button
                    type="button"
                    disabled={isResettingDemo}
                    onClick={() => setConfirmResetOpen(false)}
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
              <div className="workspace-command-feedback">
                <div className="workspace-command-feedback-copy">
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
                  aria-label="Tutup pemberitahuan"
                  className="grid h-6 w-6 cursor-pointer place-items-center rounded-none border border-[var(--color-charcoal)] bg-[var(--color-paper)]"
                >
                  <X size={12} />
                </button>
              </div>
            </div>
          )}
          <ScrollRevealMain className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
            {typeof children === "function" ? children(contextValue) : children}
          </ScrollRevealMain>

          <footer className="border-t border-[rgba(52,58,54,0.2)] bg-[var(--color-paper)]">
            <div
              className={
                "mx-auto flex max-w-[1440px] flex-wrap items-center justify-between " +
                "gap-x-6 gap-y-1 px-4 py-4 font-mono text-[length:var(--ws-badge)] font-medium uppercase " +
                "tracking-[0.04em] text-[var(--color-muted-on-light)] sm:px-6 lg:px-8"
              }
            >
              <span>TRIASE // RUANG KERJA</span>
              <span>Tech Lead meninjau usulan sebelum dijalankan.</span>
            </div>
          </footer>
        </WorkspaceNavigation>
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
