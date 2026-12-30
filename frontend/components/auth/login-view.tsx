"use client";

import { demoMode } from "@/lib/mode";
import { ScrollRevealMain } from "@/components/ui/scroll-reveal-main";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  AlertCircle,
  ArrowRight,
  AtSign,
  Check,
  Eye,
  EyeOff,
  Info,
  Lock,
  LogOut,
  Shield,
  Terminal,
  User,
  X,
} from "lucide-react";
import { AuthBlueprintPanel } from "@/components/auth/auth-blueprint-panel";
import { AuthTopBar } from "@/components/auth/auth-top-bar";
import { api } from "@/lib/api-client";
import {
  roleLabel,
  extractApiError,
  logoutActiveSession,
  saveAuthSession,
  verifyStoredSession,
  type AuthUser,
  type UserRole,
} from "@/lib/auth";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface StatusNotice {
  tone: "info" | "success" | "error";
  message: string;
}

const INPUT_SHELL_BASE =
  "relative flex items-center rounded-none border border-[var(--color-charcoal)] bg-[var(--color-white)] transition-[transform,box-shadow,background-color] duration-120 ease-out focus-within:-translate-x-px focus-within:-translate-y-px focus-within:shadow-[4px_4px_0_var(--color-charcoal)] focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[var(--color-powder-blue)] motion-reduce:transition-none";

const INPUT_SHELL_DEFAULT_SHADOW = "shadow-[3px_3px_0_var(--color-charcoal)]";

const INPUT_SHELL_ERROR =
  "shadow-[3px_3px_0_var(--color-dusty-rose),4px_4px_0_var(--color-charcoal)]";

const NOTICE_BG: Record<StatusNotice["tone"], string> = {
  info: "bg-[var(--color-powder-blue)]",
  success: "bg-[var(--color-sage)]",
  error: "bg-[var(--color-dusty-rose)]",
};

export function LoginView() {
  const router = useRouter();
  const prefersReducedMotion = useReducedMotion();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [demoLoadingRole, setDemoLoadingRole] = useState<UserRole | null>(null);
  const [activeUser, setActiveUser] = useState<AuthUser | null>(null);
  const [loginNotice, setLoginNotice] = useState<StatusNotice | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{
    identifier?: string;
    password?: string;
  }>({});

  const [forgotOpen, setForgotOpen] = useState(true);
  const [resetEmail, setResetEmail] = useState("");
  const [resetFeedback, setResetFeedback] = useState<StatusNotice | null>(null);

  useEffect(() => {
    let active = true;
    verifyStoredSession().then((user) => {
      if (active && user) {
        setActiveUser(user);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const isBusy = isSubmitting || demoLoadingRole !== null;

  const handleLoginSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isBusy) return;

    const trimmedEmail = identifier.trim().toLowerCase();
    const nextErrors: { identifier?: string; password?: string } = {};

    if (!trimmedEmail || !EMAIL_PATTERN.test(trimmedEmail)) {
      nextErrors.identifier = "Masukkan alamat email yang valid.";
    }
    if (!password) {
      nextErrors.password = "Masukkan kata sandi.";
    }

    setFieldErrors(nextErrors);

    if (Object.keys(nextErrors).length > 0) {
      setLoginNotice(null);
      return;
    }

    setIsSubmitting(true);
    setLoginNotice(null);

    try {
      const response = await api.api.auth.login.post({
        email: trimmedEmail,
        password,
      });

      if (response.error || !response.data?.token || !response.data?.user) {
        setLoginNotice({
          tone: "error",
          message: extractApiError(
            response.error,
            "Email atau kata sandi salah. Coba lagi.",
          ),
        });
        return;
      }

      saveAuthSession({
        token: response.data.token,
        user: response.data.user,
      });
      setActiveUser(response.data.user);
      setPassword("");
      setLoginNotice({
        tone: "success",
        message: "Berhasil masuk. Membuka ruang kerja…",
      });
      router.push("/incidents");
    } catch {
      setLoginNotice({
        tone: "error",
        message: "Server login tidak dapat dihubungi. Coba lagi.",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDemoLogin = async (role: UserRole) => {
    if (isBusy) return;

    setDemoLoadingRole(role);
    setFieldErrors({});
    setLoginNotice(null);

    try {
      const response = await api.api.auth["demo-login"].post({ role });

      if (response.error || !response.data?.token || !response.data?.user) {
        setLoginNotice({
          tone: "error",
          message: extractApiError(
            response.error,
            "Gagal masuk ke demo. Pastikan akun demo sudah tersedia.",
          ),
        });
        return;
      }

      saveAuthSession({
        token: response.data.token,
        user: response.data.user,
      });
      setActiveUser(response.data.user);
      setLoginNotice({
        tone: "success",
        message: `Masuk ke demo sebagai ${roleLabel(role)}. Membuka ruang kerja…`,
      });
      router.push("/incidents");
    } catch {
      setLoginNotice({
        tone: "error",
        message: "Server login tidak dapat dihubungi. Coba lagi.",
      });
    } finally {
      setDemoLoadingRole(null);
    }
  };

  const handleLogout = async () => {
    setIsSubmitting(true);
    try {
      await logoutActiveSession();
      setActiveUser(null);
      setLoginNotice({
        tone: "info",
        message: "Anda sudah keluar.",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResetSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = resetEmail.trim();

    if (!trimmed || !EMAIL_PATTERN.test(trimmed)) {
      setResetFeedback({
        tone: "error",
        message: "Masukkan alamat email yang valid.",
      });
      return;
    }

    setResetFeedback({
      tone: "info",
      message: "Fitur atur ulang kata sandi belum tersedia.",
    });
  };

  return (
    <div
      className={
        "grid min-h-svh w-full grid-cols-2 bg-[var(--color-paper)] " +
        "text-[var(--color-charcoal)] max-[960px]:grid-cols-1 " +
        "max-[960px]:grid-rows-[84px_auto] max-[520px]:grid-rows-[64px_auto]"
      }
    >
      <AuthBlueprintPanel variant="login" />

      <ScrollRevealMain
        className={
          "flex min-h-svh min-w-0 flex-col bg-[var(--color-paper)] " +
          "bg-[linear-gradient(rgba(52,58,54,0.04)_1px,transparent_1px),linear-gradient(90deg,rgba(52,58,54,0.04)_1px,transparent_1px)] " +
          "bg-[size:48px_48px] max-[960px]:order-1 " +
          "max-[960px]:min-h-[calc(100svh-84px)] " +
          "max-[520px]:min-h-[calc(100svh-64px)]"
        }
      >
        <AuthTopBar actionLabel="Buat akun" actionHref="/register" />

        <div
          className={
            "mx-auto flex w-full max-w-[448px] flex-1 flex-col justify-center " +
            "px-[clamp(24px,4vw,32px)] py-[clamp(32px,5vh,56px)] " +
            "max-[520px]:px-[18px] max-[520px]:pt-7 max-[520px]:pb-9"
          }
        >
          <div className="mb-7" data-scroll-reveal="rise">
            <h1
              className={
                "m-0 font-sans text-[clamp(44px,4.6vw,62px)] font-[850] uppercase " +
                "leading-[0.92] tracking-[-0.055em] text-[var(--color-charcoal)] " +
                "max-[520px]:text-[40px]"
              }
            >
              Halo!
            </h1>
            <p className="mt-3 mb-0 font-mono text-[11px] font-medium uppercase leading-[1.55] tracking-[0.04em] text-[var(--color-muted-on-light)]">
              Masuk untuk melanjutkan investigasi insiden.
            </p>
          </div>

          <form className="flex flex-col gap-[18px]" onSubmit={handleLoginSubmit} noValidate>
            {activeUser && (
              <div
                className={
                  "flex flex-col gap-[10px] rounded-none border " +
                  "border-[var(--color-charcoal)] bg-[var(--color-sage)] p-3 " +
                  "text-[var(--color-charcoal)] shadow-[3px_3px_0_var(--color-charcoal)]"
                }
                role="status"
                aria-live="polite"
              >
                <div className="flex items-start gap-[9px] font-mono text-[11px] font-medium leading-[1.45]">
                  <Check
                    size={14}
                    strokeWidth={2.5}
                    aria-hidden="true"
                    className="mt-[2px] shrink-0"
                  />
                  <div>
                    <strong className="block font-bold">
                      {activeUser.name} ({roleLabel(activeUser.role)})
                    </strong>
                    <span>{activeUser.email}</span>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    href="/incidents"
                    className={
                      "inline-flex min-h-8 items-center gap-[6px] rounded-none border " +
                      "border-[var(--color-charcoal)] bg-[var(--color-charcoal)] px-[11px] " +
                      "text-[var(--color-paper)] no-underline " +
                      "shadow-[2px_2px_0_var(--color-paper)] " +
                      "transition-[transform,box-shadow,background-color] duration-120 " +
                      "ease-out hover:-translate-x-px hover:-translate-y-px " +
                      "hover:bg-[var(--color-powder-blue)] hover:text-[var(--color-charcoal)] " +
                      "hover:shadow-[3px_3px_0_var(--color-charcoal)] " +
                      "motion-reduce:transition-none"
                    }
                  >
                    <span className="font-mono text-[10px] font-bold uppercase leading-none tracking-[0.08em]">
                      Buka daftar insiden
                    </span>
                    <ArrowRight size={12} aria-hidden="true" />
                  </Link>
                  <Link
                    href="/"
                    className={
                      "inline-flex min-h-8 items-center gap-[6px] rounded-none border " +
                      "border-[var(--color-charcoal)] bg-[var(--color-paper)] px-[11px] " +
                      "text-[var(--color-charcoal)] no-underline " +
                      "shadow-[2px_2px_0_var(--color-charcoal)] " +
                      "transition-[transform,box-shadow,background-color] duration-120 " +
                      "ease-out hover:-translate-x-px hover:-translate-y-px " +
                      "hover:bg-[var(--color-white)] " +
                      "hover:shadow-[3px_3px_0_var(--color-charcoal)] " +
                      "motion-reduce:transition-none"
                    }
                  >
                    <span className="font-mono text-[10px] font-bold uppercase leading-none tracking-[0.08em]">
                      Kembali ke beranda
                    </span>
                    <ArrowRight size={12} aria-hidden="true" />
                  </Link>
                  <button
                    type="button"
                    className={
                      "inline-flex min-h-8 cursor-pointer items-center gap-[6px] rounded-none " +
                      "border border-[var(--color-charcoal)] bg-[var(--color-paper)] px-[11px] " +
                      "text-[var(--color-charcoal)] shadow-[2px_2px_0_var(--color-charcoal)] " +
                      "transition-[transform,box-shadow,background-color] duration-120 " +
                      "ease-out hover:-translate-x-px hover:-translate-y-px " +
                      "hover:bg-[var(--color-white)] " +
                      "hover:shadow-[3px_3px_0_var(--color-charcoal)] disabled:cursor-wait " +
                      "disabled:opacity-65 motion-reduce:transition-none"
                    }
                    onClick={handleLogout}
                    disabled={isBusy}
                  >
                    <LogOut size={12} aria-hidden="true" />
                    <span className="font-mono text-[10px] font-bold uppercase leading-none tracking-[0.08em]">
                      Keluar
                    </span>
                  </button>
                </div>
              </div>
            )}

            <div className="flex flex-col gap-[7px]">
              <label
                className="font-mono text-[10px] font-bold uppercase leading-none tracking-[0.12em] text-[var(--color-charcoal)]"
                htmlFor="login-identifier"
              >
                Alamat email
              </label>
              <div
                className={`${INPUT_SHELL_BASE} ${fieldErrors.identifier ? INPUT_SHELL_ERROR : INPUT_SHELL_DEFAULT_SHADOW}`}
              >
                <span
                  className="pointer-events-none grid h-[46px] flex-[0_0_42px] place-items-center border-r border-[rgba(52,58,54,0.2)] text-[var(--color-muted-on-light)]"
                  aria-hidden="true"
                >
                  <User size={16} strokeWidth={1.8} />
                </span>
                <input
                  id="login-identifier"
                  name="email"
                  type="email"
                  autoComplete="email"
                  placeholder="nama@perusahaan.com"
                  className={
                    "h-[46px] min-w-0 flex-1 rounded-none border-0 bg-transparent px-3 " +
                    "font-sans text-[13px] font-medium leading-[1.2] " +
                    "text-[var(--color-charcoal)] outline-none placeholder:font-mono " +
                    "placeholder:text-[11px] placeholder:font-normal placeholder:uppercase " +
                    "placeholder:leading-[1.2] placeholder:tracking-[0.04em] " +
                    "placeholder:text-[var(--color-muted)] placeholder:opacity-80"
                  }
                  value={identifier}
                  disabled={isBusy}
                  onChange={(event) => {
                    setIdentifier(event.target.value);
                    if (fieldErrors.identifier) {
                      setFieldErrors((prev) => ({
                        ...prev,
                        identifier: undefined,
                      }));
                    }
                    if (loginNotice) setLoginNotice(null);
                  }}
                  aria-invalid={Boolean(fieldErrors.identifier)}
                  aria-describedby={
                    fieldErrors.identifier ? "login-identifier-error" : undefined
                  }
                />
                {identifier.length > 0 && !isBusy && (
                  <button
                    type="button"
                    className={
                      "grid h-[46px] flex-[0_0_40px] cursor-pointer place-items-center " +
                      "rounded-none border-0 border-l border-[rgba(52,58,54,0.16)] " +
                      "bg-transparent p-0 text-[var(--color-muted-on-light)] " +
                      "transition-[background-color,color] duration-120 ease-out " +
                      "hover:bg-[var(--color-soft-gray)] hover:text-[var(--color-charcoal)] " +
                      "focus-visible:outline-2 focus-visible:-outline-offset-2 " +
                      "focus-visible:outline-[var(--color-charcoal)]"
                    }
                    onClick={() => {
                      setIdentifier("");
                      if (loginNotice) setLoginNotice(null);
                    }}
                    aria-label="Hapus alamat email"
                  >
                    <X size={15} strokeWidth={2} aria-hidden="true" />
                  </button>
                )}
              </div>
              {fieldErrors.identifier && (
                <p
                  id="login-identifier-error"
                  className={
                    "m-0 inline-flex items-center gap-[6px] rounded-none border " +
                    "border-[var(--color-charcoal)] bg-[var(--color-dusty-rose)] px-[9px] " +
                    "py-[6px] font-mono text-[10px] font-semibold leading-[1.35] " +
                    "tracking-[0.04em] text-[var(--color-charcoal)]"
                  }
                  role="alert"
                >
                  <AlertCircle size={12} aria-hidden="true" />
                  <span>{fieldErrors.identifier}</span>
                </p>
              )}
            </div>

            <div className="flex flex-col gap-[7px]">
              <label
                className="font-mono text-[10px] font-bold uppercase leading-none tracking-[0.12em] text-[var(--color-charcoal)]"
                htmlFor="login-password"
              >
                Kata sandi
              </label>
              <div
                className={`${INPUT_SHELL_BASE} ${fieldErrors.password ? INPUT_SHELL_ERROR : INPUT_SHELL_DEFAULT_SHADOW}`}
              >
                <span
                  className="pointer-events-none grid h-[46px] flex-[0_0_42px] place-items-center border-r border-[rgba(52,58,54,0.2)] text-[var(--color-muted-on-light)]"
                  aria-hidden="true"
                >
                  <Lock size={16} strokeWidth={1.8} />
                </span>
                <input
                  id="login-password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  placeholder="Masukkan kata sandi"
                  className={
                    "h-[46px] min-w-0 flex-1 rounded-none border-0 bg-transparent px-3 " +
                    "font-sans text-[13px] font-medium leading-[1.2] " +
                    "text-[var(--color-charcoal)] outline-none placeholder:font-mono " +
                    "placeholder:text-[11px] placeholder:font-normal placeholder:uppercase " +
                    "placeholder:leading-[1.2] placeholder:tracking-[0.04em] " +
                    "placeholder:text-[var(--color-muted)] placeholder:opacity-80"
                  }
                  value={password}
                  disabled={isBusy}
                  onChange={(event) => {
                    setPassword(event.target.value);
                    if (fieldErrors.password) {
                      setFieldErrors((prev) => ({
                        ...prev,
                        password: undefined,
                      }));
                    }
                    if (loginNotice) setLoginNotice(null);
                  }}
                  aria-invalid={Boolean(fieldErrors.password)}
                  aria-describedby={fieldErrors.password ? "login-password-error" : undefined}
                />
                <button
                  type="button"
                  className={
                    "grid h-[46px] flex-[0_0_40px] cursor-pointer place-items-center " +
                    "rounded-none border-0 border-l border-[rgba(52,58,54,0.16)] " +
                    "bg-transparent p-0 text-[var(--color-muted-on-light)] " +
                    "transition-[background-color,color] duration-120 ease-out " +
                    "hover:bg-[var(--color-soft-gray)] hover:text-[var(--color-charcoal)] " +
                    "focus-visible:outline-2 focus-visible:-outline-offset-2 " +
                    "focus-visible:outline-[var(--color-charcoal)]"
                  }
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
                  aria-pressed={showPassword}
                >
                  {showPassword ? (
                    <EyeOff size={16} strokeWidth={1.8} aria-hidden="true" />
                  ) : (
                    <Eye size={16} strokeWidth={1.8} aria-hidden="true" />
                  )}
                </button>
              </div>
              {fieldErrors.password && (
                <p
                  id="login-password-error"
                  className={
                    "m-0 inline-flex items-center gap-[6px] rounded-none border " +
                    "border-[var(--color-charcoal)] bg-[var(--color-dusty-rose)] px-[9px] " +
                    "py-[6px] font-mono text-[10px] font-semibold leading-[1.35] " +
                    "tracking-[0.04em] text-[var(--color-charcoal)]"
                  }
                  role="alert"
                >
                  <AlertCircle size={12} aria-hidden="true" />
                  <span>{fieldErrors.password}</span>
                </p>
              )}
            </div>

            <button
              type="submit"
              className={
                "mt-1 flex min-h-12 w-full cursor-pointer items-center justify-between " +
                "rounded-none border border-[var(--color-charcoal)] " +
                "bg-[var(--color-sage)] px-[18px] text-[var(--color-charcoal)] " +
                "shadow-[4px_4px_0_var(--color-charcoal)] " +
                "transition-[transform,box-shadow,background-color] duration-120 " +
                "ease-out hover:-translate-x-px hover:-translate-y-px " +
                "hover:bg-[var(--color-powder-blue)] " +
                "hover:shadow-[5px_5px_0_var(--color-charcoal)] active:translate-x-[2px] " +
                "active:translate-y-[2px] " +
                "active:shadow-[2px_2px_0_var(--color-charcoal)] focus-visible:outline-2 " +
                "focus-visible:outline-offset-[3px] " +
                "focus-visible:outline-[var(--color-charcoal)] disabled:translate-x-0 " +
                "disabled:translate-y-0 disabled:cursor-wait disabled:opacity-[0.72] " +
                "disabled:shadow-[3px_3px_0_var(--color-charcoal)] " +
                "motion-reduce:transition-none"
              }
              disabled={isBusy}
            >
              <span
                className={
                  "flex w-full items-center justify-center font-mono text-[12px] font-bold " +
                  "uppercase leading-none tracking-[0.14em] text-[var(--color-charcoal)]"
                }
              >
                {isSubmitting ? "MEMPROSES…" : "MASUK"}
              </span>
            </button>

            {loginNotice && (
              <div
                className={`flex items-start gap-[10px] rounded-none border border-[var(--color-charcoal)] px-3 py-[11px] font-mono text-[11px] font-medium leading-[1.45] text-[var(--color-charcoal)] shadow-[3px_3px_0_var(--color-charcoal)] ${NOTICE_BG[loginNotice.tone]}`}
                role={loginNotice.tone === "error" ? "alert" : "status"}
                aria-live="polite"
              >
                {loginNotice.tone === "error" ? (
                  <AlertCircle
                    size={14}
                    strokeWidth={2}
                    aria-hidden="true"
                    className="mt-px shrink-0"
                  />
                ) : loginNotice.tone === "success" ? (
                  <Check
                    size={14}
                    strokeWidth={2.5}
                    aria-hidden="true"
                    className="mt-px shrink-0"
                  />
                ) : (
                  <Info
                    size={14}
                    strokeWidth={2}
                    aria-hidden="true"
                    className="mt-px shrink-0"
                  />
                )}
                <span>{loginNotice.message}</span>
              </div>
            )}
          </form>

          {demoMode && (
            <>
              <div className="mt-[18px] flex flex-col gap-[9px] border-t border-[rgba(52,58,54,0.2)] pt-4">
                <span className="font-mono text-[9px] font-bold uppercase leading-none tracking-[0.13em] text-[var(--color-muted-on-light)]">
                  Coba demo sebagai
                </span>
                <div className="grid grid-cols-2 gap-[10px]">
                  <button
                    type="button"
                    className={
                      "inline-flex min-h-[38px] cursor-pointer items-center justify-center " +
                      "gap-[7px] rounded-none border border-[var(--color-charcoal)] " +
                      "bg-[var(--color-white)] px-[10px] text-[var(--color-charcoal)] " +
                      "shadow-[2px_2px_0_var(--color-charcoal)] " +
                      "transition-[transform,box-shadow,background-color] duration-120 " +
                      "ease-out hover:-translate-x-px hover:-translate-y-px " +
                      "hover:bg-[var(--color-powder-blue)] " +
                      "hover:shadow-[3px_3px_0_var(--color-charcoal)] active:translate-x-px " +
                      "active:translate-y-px active:shadow-[1px_1px_0_var(--color-charcoal)] " +
                      "disabled:cursor-wait disabled:opacity-65 motion-reduce:transition-none"
                    }
                    disabled={isBusy}
                    onClick={() => handleDemoLogin("TECH_LEAD")}
                  >
                    <Shield size={13} strokeWidth={2} aria-hidden="true" />
                    <span className="font-mono text-[10px] font-bold uppercase leading-none tracking-[0.08em] text-[var(--color-charcoal)]">
                      {demoLoadingRole === "TECH_LEAD" ? "Memuat…" : "Tech Lead"}
                    </span>
                  </button>
                  <button
                    type="button"
                    className={
                      "inline-flex min-h-[38px] cursor-pointer items-center justify-center " +
                      "gap-[7px] rounded-none border border-[var(--color-charcoal)] " +
                      "bg-[var(--color-white)] px-[10px] text-[var(--color-charcoal)] " +
                      "shadow-[2px_2px_0_var(--color-charcoal)] " +
                      "transition-[transform,box-shadow,background-color] duration-120 " +
                      "ease-out hover:-translate-x-px hover:-translate-y-px " +
                      "hover:bg-[var(--color-powder-blue)] " +
                      "hover:shadow-[3px_3px_0_var(--color-charcoal)] active:translate-x-px " +
                      "active:translate-y-px active:shadow-[1px_1px_0_var(--color-charcoal)] " +
                      "disabled:cursor-wait disabled:opacity-65 motion-reduce:transition-none"
                    }
                    disabled={isBusy}
                    onClick={() => handleDemoLogin("DEVELOPER")}
                  >
                    <Terminal size={13} strokeWidth={2} aria-hidden="true" />
                    <span className="font-mono text-[10px] font-bold uppercase leading-none tracking-[0.08em] text-[var(--color-charcoal)]">
                      {demoLoadingRole === "DEVELOPER" ? "Memuat…" : "Developer"}
                    </span>
                  </button>
                </div>
              </div>

              <div className="mt-7 flex flex-col items-stretch gap-[10px]">
                <AnimatePresence initial={false}>
                  {forgotOpen && (
                    <motion.div
                      id="forgot-password-panel"
                      className="relative rounded-none border border-[var(--color-charcoal)] bg-[var(--color-white)] p-4 shadow-[4px_4px_0_var(--color-charcoal)]"
                      initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={prefersReducedMotion ? undefined : { opacity: 0, y: 4 }}
                      transition={{ duration: 0.16, ease: "easeOut" }}
                    >
                      <div className="mb-2 flex items-center justify-between gap-2">
                        <span className="font-mono text-[9px] font-bold uppercase leading-none tracking-[0.14em] text-[var(--color-muted-on-light)]">
                          PEMULIHAN AKUN
                        </span>
                      </div>
                      <p className="mt-0 mb-3 font-sans text-[11px] font-medium leading-[1.5] text-[var(--color-charcoal)]">
                        Fitur atur ulang kata sandi belum tersedia.
                      </p>
                      <form
                        className="flex items-stretch gap-2 max-[520px]:flex-col"
                        onSubmit={handleResetSubmit}
                        noValidate
                      >
                        <div
                          className={
                            "flex min-w-0 flex-1 items-center rounded-none border " +
                            "border-[var(--color-charcoal)] bg-[var(--color-paper)] " +
                            "focus-within:bg-[var(--color-white)] focus-within:outline-2 " +
                            "focus-within:outline-offset-1 " +
                            "focus-within:outline-[var(--color-powder-blue)]"
                          }
                        >
                          <span
                            className="pointer-events-none grid h-[38px] flex-[0_0_36px] place-items-center border-r border-[rgba(52,58,54,0.2)] text-[var(--color-muted-on-light)]"
                            aria-hidden="true"
                          >
                            <AtSign size={14} strokeWidth={2} />
                          </span>
                          <input
                            type="email"
                            name="resetEmail"
                            aria-label="Email pemulihan"
                            placeholder="nama@contoh.com"
                            className={
                              "h-[38px] min-w-0 flex-1 rounded-none border-0 bg-transparent px-[10px] " +
                              "font-sans text-[12px] font-medium leading-none " +
                              "text-[var(--color-charcoal)] outline-none placeholder:font-mono " +
                              "placeholder:text-[10px] placeholder:font-normal placeholder:uppercase " +
                              "placeholder:text-[var(--color-muted)]"
                            }
                            value={resetEmail}
                            onChange={(event) => {
                              setResetEmail(event.target.value);
                              if (resetFeedback) setResetFeedback(null);
                            }}
                          />
                        </div>
                        <button
                          type="submit"
                          className={
                            "group h-10 min-w-[82px] shrink-0 cursor-pointer rounded-none border " +
                            "border-[var(--color-charcoal)] bg-[var(--color-charcoal)] px-[14px] " +
                            "shadow-[2px_2px_0_var(--color-powder-blue)] " +
                            "transition-[transform,box-shadow,background-color] duration-120 " +
                            "ease-out hover:-translate-x-px hover:-translate-y-px " +
                            "hover:bg-[var(--color-powder-blue)] " +
                            "hover:shadow-[3px_3px_0_var(--color-charcoal)] active:translate-x-px " +
                            "active:translate-y-px active:shadow-[1px_1px_0_var(--color-charcoal)] " +
                            "max-[520px]:w-full motion-reduce:transition-none"
                          }
                        >
                          <span className="font-mono text-[10px] font-bold uppercase leading-none tracking-[0.12em] text-[var(--color-paper)] group-hover:text-[var(--color-charcoal)]">
                            Atur ulang
                          </span>
                        </button>
                      </form>
                      {resetFeedback && (
                        <p
                          className={`mt-[10px] mb-0 inline-flex items-center gap-[6px] rounded-none border border-[var(--color-charcoal)] px-[9px] py-[6px] font-mono text-[10px] font-semibold leading-[1.4] tracking-[0.04em] text-[var(--color-charcoal)] ${
                            resetFeedback.tone === "error"
                              ? "bg-[var(--color-dusty-rose)]"
                              : "bg-[var(--color-sage)]"
                          }`}
                          role={resetFeedback.tone === "error" ? "alert" : "status"}
                        >
                          {resetFeedback.tone === "error" ? (
                            <AlertCircle size={12} aria-hidden="true" />
                          ) : (
                            <Info size={12} aria-hidden="true" />
                          )}
                          <span>{resetFeedback.message}</span>
                        </p>
                      )}
                      <div
                        aria-hidden="true"
                        className={
                          "pointer-events-none absolute -bottom-[6px] left-6 h-[10px] w-[10px] " +
                          "rotate-45 border-r border-b border-[var(--color-charcoal)] " +
                          "bg-[var(--color-white)]"
                        }
                      />
                    </motion.div>
                  )}
                </AnimatePresence>

                <button
                  type="button"
                  className={
                    "inline-flex cursor-pointer items-center gap-[6px] self-start " +
                    "rounded-none border-0 border-b border-[var(--color-charcoal)] " +
                    "bg-transparent px-0 py-1 text-[var(--color-charcoal)] " +
                    "transition-[background-color] duration-120 ease-out " +
                    "hover:bg-[var(--color-soft-gray)]"
                  }
                  aria-expanded={forgotOpen}
                  aria-controls="forgot-password-panel"
                  onClick={() => setForgotOpen((prev) => !prev)}
                >
                  <span className="font-mono text-[10px] font-semibold uppercase leading-[1.2] tracking-[0.09em] text-[var(--color-charcoal)]">
                    Lupa kata sandi?
                  </span>
                </button>
              </div>
            </>
          )}
        </div>
      </ScrollRevealMain>
    </div>
  );
}
