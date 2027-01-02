"use client";

import { ScrollRevealMain } from "@/components/ui/scroll-reveal-main";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useSyncExternalStore, type FormEvent } from "react";
import {
  Folder,
  AlertCircle,
  ArrowRight,
  Check,
  Eye,
  EyeOff,
  Info,
  Lock,
  LogOut,
  Mail,
  Minus,
  ShieldCheck,
  User,
} from "lucide-react";
import { AuthBlueprintPanel } from "@/components/auth/auth-blueprint-panel";
import { AuthTopBar } from "@/components/auth/auth-top-bar";
import { evaluatePasswordStrength } from "@/components/auth/password-strength";
import { api } from "@/lib/api-client";
import {
  roleLabel,
  extractApiError,
  logoutActiveSession,
  saveAuthSession,
  verifyStoredSession,
  type AuthUser,
} from "@/lib/auth";

function subscribeToLink(notify: () => void) {
  window.addEventListener("hashchange", notify);
  return () => window.removeEventListener("hashchange", notify);
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface RegisterErrors {
  fullName?: string;
  email?: string;
  password?: string;
  confirmPassword?: string;
}

interface StatusNotice {
  tone: "info" | "success" | "error";
  message: string;
}

const INPUT_SHELL_BASE =
  "relative flex items-center rounded-none border border-[var(--color-charcoal)] bg-[var(--color-white)] transition-[transform,box-shadow,background-color] duration-120 ease-out focus-within:-translate-x-px focus-within:-translate-y-px focus-within:shadow-[4px_4px_0_var(--color-charcoal)] focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[var(--color-powder-blue)] motion-reduce:transition-none";

const INPUT_SHELL_DEFAULT_SHADOW = "shadow-[3px_3px_0_var(--color-charcoal)]";

const INPUT_SHELL_ERROR =
  "shadow-[3px_3px_0_var(--color-dusty-rose),4px_4px_0_var(--color-charcoal)]";

const INPUT_SHELL_MATCH =
  "shadow-[3px_3px_0_var(--color-sage),4px_4px_0_var(--color-charcoal)]";

const STRENGTH_BAR_BG: Record<0 | 25 | 50 | 75 | 100, string> = {
  0: "bg-transparent",
  25: "bg-[var(--color-error-text)]",
  50: "bg-[var(--color-warning-text)]",
  75: "bg-[var(--color-info-text)]",
  100: "bg-[var(--color-primary)]",
};

const NOTICE_BG: Record<StatusNotice["tone"], string> = {
  info: "bg-[var(--color-powder-blue)]",
  success: "bg-[var(--color-sage)]",
  error: "bg-[var(--color-dusty-rose)]",
};

export function RegisterView() {
  const router = useRouter();
  const hash = useSyncExternalStore(subscribeToLink, () => window.location.hash, () => "");
  const inviteToken = new URLSearchParams(hash.slice(1)).get("invite");
  const joining = inviteToken !== null;
  const [projectName, setProjectName] = useState("");
  const [preview, setPreview] = useState<{ token: string; name?: string } | null>(null);
  const invitation = preview?.token === inviteToken ? preview : null;
  const blocked = joining && !invitation?.name;
  const submitLabel = joining ? "Gabung ke proyek" : "Buat proyek";

  useEffect(() => {
    if (inviteToken === null) return;
    let active = true;
    void api.api.team.preview.post({ token: inviteToken }).then((result) => {
      if (active) setPreview({ token: inviteToken, name: result.data?.projectName });
    }).catch(() => {
      if (active) setPreview({ token: inviteToken });
    });
    return () => { active = false; };
  }, [inviteToken]);

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [activeUser, setActiveUser] = useState<AuthUser | null>(null);
  const [errors, setErrors] = useState<RegisterErrors>({});
  const [submitNotice, setSubmitNotice] = useState<StatusNotice | null>(null);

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

  const strength = useMemo(() => evaluatePasswordStrength(password), [password]);

  const hasConfirmInput = confirmPassword.length > 0;
  const confirmMismatch = hasConfirmInput && confirmPassword !== password;
  const confirmMatch = hasConfirmInput && password.length > 0 && confirmPassword === password;

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSubmitting || blocked) return;
    if (!joining && projectName.trim().length < 2) {
      setSubmitNotice({ tone: "error", message: "Nama proyek minimal 2 karakter." });
      document.getElementById("register-project")?.focus();
      return;
    }

    const trimmedName = fullName.trim();
    const trimmedEmail = email.trim().toLowerCase();
    const nextErrors: RegisterErrors = {};

    if (trimmedName.length < 2) {
      nextErrors.fullName = "Masukkan nama lengkap, minimal 2 karakter.";
    }
    if (!trimmedEmail || !EMAIL_PATTERN.test(trimmedEmail)) {
      nextErrors.email = "Masukkan alamat email yang valid.";
    }
    if (!strength.isValid) {
      nextErrors.password = "Penuhi keempat syarat kata sandi.";
    }
    if (!confirmPassword) {
      nextErrors.confirmPassword = "Ulangi kata sandi.";
    } else if (confirmPassword !== password) {
      nextErrors.confirmPassword = "Kata sandi tidak sama.";
    }

    setErrors(nextErrors);

    if (Object.keys(nextErrors).length > 0) {
      setSubmitNotice(null);
      return;
    }

    setIsSubmitting(true);
    setSubmitNotice(null);

    try {
      const response = await api.api.auth.register.post({
        ...(joining ? { inviteToken } : { projectName: projectName.trim() }),
        name: trimmedName,
        email: trimmedEmail,
        password,
      });

      if (response.error || !response.data?.token || !response.data?.user) {
        const message = extractApiError(
          response.error,
          "Gagal membuat akun. Coba lagi.",
        );
        if (response.status === 409) {
          setErrors({ email: message });
        }
        setSubmitNotice({
          tone: "error",
          message,
        });
        return;
      }

      saveAuthSession({
        token: response.data.token,
        user: response.data.user,
      });
      setActiveUser(response.data.user);
      setPassword("");
      setConfirmPassword("");
      setSubmitNotice({
        tone: "success",
        message: "Akun berhasil dibuat. Membuka ruang kerja…",
      });
      router.replace(joining ? "/incidents" : "/team");
    } catch {
      setSubmitNotice({
        tone: "error",
        message: "Server login tidak dapat dihubungi. Coba lagi.",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleLogout = async () => {
    setIsSubmitting(true);
    try {
      await logoutActiveSession();
      setActiveUser(null);
      setSubmitNotice({
        tone: "info",
        message: "Anda sudah keluar.",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className={
        "grid min-h-svh w-full grid-cols-2 bg-[var(--color-paper)] " +
        "text-[var(--color-charcoal)] max-[960px]:grid-cols-1 " +
        "max-[960px]:grid-rows-[84px_auto] max-[520px]:grid-rows-[64px_auto]"
      }
    >
      <ScrollRevealMain
        className={
          "flex min-h-svh min-w-0 flex-col bg-[var(--color-paper)] " +
          "bg-[linear-gradient(rgba(52,58,54,0.04)_1px,transparent_1px),linear-gradient(90deg,rgba(52,58,54,0.04)_1px,transparent_1px)] " +
          "bg-[size:48px_48px] max-[960px]:order-1 " +
          "max-[960px]:min-h-[calc(100svh-84px)] " +
          "max-[520px]:min-h-[calc(100svh-64px)]"
        }
      >
        <AuthTopBar actionLabel="Masuk" actionHref="/login" />

        <div
          className={
            "mx-auto flex w-full max-w-[448px] flex-1 flex-col justify-center " +
            "px-[clamp(24px,4vw,32px)] py-[clamp(32px,5vh,56px)] " +
            "max-[520px]:px-[18px] max-[520px]:pt-7 max-[520px]:pb-9"
          }
        >
          <div className="mb-7">
            <h1
              data-scroll-reveal="rise"
              className={
                "m-0 font-sans text-[clamp(44px,4.6vw,62px)] font-[850] uppercase " +
                "leading-[0.92] tracking-[-0.055em] text-[var(--color-charcoal)] " +
                "max-[520px]:text-[40px]"
              }
            >
              {joining ? "Gabung tim" : "Buat proyek"}
            </h1>
            <p className="mt-3 mb-0 text-base leading-relaxed wrap-anywhere text-[var(--color-muted-on-light)]">
              {!joining && "Anda akan menjadi Tech Lead. Setelah daftar, Anda bisa mengundang Developer dan menghubungkan aplikasi."}
              {joining && !invitation && "Memeriksa undangan…"}
              {invitation?.name && <>Anda diundang ke <strong>{invitation.name}</strong> sebagai Developer. Masukkan email yang diundang dan buat kata sandi sendiri.</>}
              {invitation && !invitation.name && <span role="alert">Undangan tidak bisa dibuka. Muat ulang halaman atau minta tautan baru ke Tech Lead.</span>}
            </p>
          </div>

          <form className="flex flex-col gap-[18px]" onSubmit={handleSubmit} noValidate>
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
                    disabled={isSubmitting}
                  >
                    <LogOut size={12} aria-hidden="true" />
                    <span className="font-mono text-[10px] font-bold uppercase leading-none tracking-[0.08em]">
                      Keluar
                    </span>
                  </button>
                </div>
              </div>
            )}

            {!joining && (
              <div className="flex flex-col gap-[7px]">
                <label className="font-mono text-xs font-bold uppercase tracking-wider" htmlFor="register-project">
                  Nama proyek
                </label>
                <div className={INPUT_SHELL_BASE + " " + INPUT_SHELL_DEFAULT_SHADOW}>
                  <span className="grid h-[46px] w-[42px] place-items-center border-r border-[var(--color-rule)]">
                    <Folder size={16} aria-hidden="true" />
                  </span>
                  <input id="register-project" name="projectName" required maxLength={100}
                    className="h-[46px] min-w-0 flex-1 px-3 outline-none"
                    placeholder="Contoh, Lereng Kopi" autoComplete="organization"
                    value={projectName} onChange={(event) => setProjectName(event.target.value)} />
                </div>
                <p className="text-sm text-[var(--color-muted-on-light)]">Untuk bergabung dengan tim, buka tautan undangan dari Tech Lead.</p>
              </div>
            )}

            <div className="flex flex-col gap-[7px]">
              <label
                className="font-mono text-[10px] font-bold uppercase leading-none tracking-[0.12em] text-[var(--color-charcoal)]"
                htmlFor="register-name"
              >
                Nama lengkap
              </label>
              <div
                className={`${INPUT_SHELL_BASE} ${errors.fullName ? INPUT_SHELL_ERROR : INPUT_SHELL_DEFAULT_SHADOW}`}
              >
                <span
                  className="pointer-events-none grid h-[46px] flex-[0_0_42px] place-items-center border-r border-[rgba(52,58,54,0.2)] text-[var(--color-muted-on-light)]"
                  aria-hidden="true"
                >
                  <User size={16} strokeWidth={1.8} />
                </span>
                <input
                  id="register-name"
                  name="fullName"
                  type="text"
                  autoComplete="name"
                  placeholder="Alex Mercer"
                  className={
                    "h-[46px] min-w-0 flex-1 rounded-none border-0 bg-transparent px-3 " +
                    "font-sans text-[13px] font-medium leading-[1.2] " +
                    "text-[var(--color-charcoal)] outline-none placeholder:font-mono " +
                    "placeholder:font-normal " +
                    "placeholder:leading-[1.2] placeholder:tracking-[0.04em] " +
                    "placeholder:text-[var(--color-muted)] placeholder:opacity-80"
                  }
                  value={fullName}
                  disabled={isSubmitting}
                  onChange={(event) => {
                    setFullName(event.target.value);
                    if (errors.fullName) {
                      setErrors((prev) => ({ ...prev, fullName: undefined }));
                    }
                    if (submitNotice) setSubmitNotice(null);
                  }}
                  aria-invalid={Boolean(errors.fullName)}
                  aria-describedby={errors.fullName ? "register-name-error" : undefined}
                />
              </div>
              {errors.fullName && (
                <p
                  id="register-name-error"
                  className={
                    "m-0 inline-flex items-center gap-[6px] rounded-none border " +
                    "border-[var(--color-charcoal)] bg-[var(--color-dusty-rose)] px-[9px] " +
                    "py-[6px] font-mono text-[10px] font-semibold leading-[1.35] " +
                    "tracking-[0.04em] text-[var(--color-charcoal)]"
                  }
                  role="alert"
                >
                  <AlertCircle size={12} aria-hidden="true" />
                  <span>{errors.fullName}</span>
                </p>
              )}
            </div>

            <div className="flex flex-col gap-[7px]">
              <label
                className="font-mono text-[10px] font-bold uppercase leading-none tracking-[0.12em] text-[var(--color-charcoal)]"
                htmlFor="register-email"
              >
                Alamat email
              </label>
              <div
                className={`${INPUT_SHELL_BASE} ${errors.email ? INPUT_SHELL_ERROR : INPUT_SHELL_DEFAULT_SHADOW}`}
              >
                <span
                  className="pointer-events-none grid h-[46px] flex-[0_0_42px] place-items-center border-r border-[rgba(52,58,54,0.2)] text-[var(--color-muted-on-light)]"
                  aria-hidden="true"
                >
                  <Mail size={16} strokeWidth={1.8} />
                </span>
                <input
                  id="register-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  placeholder="operator@triase.dev"
                  className={
                    "h-[46px] min-w-0 flex-1 rounded-none border-0 bg-transparent px-3 " +
                    "font-sans text-[13px] font-medium leading-[1.2] " +
                    "text-[var(--color-charcoal)] outline-none placeholder:font-mono " +
                    "placeholder:font-normal " +
                    "placeholder:leading-[1.2] placeholder:tracking-[0.04em] " +
                    "placeholder:text-[var(--color-muted)] placeholder:opacity-80"
                  }
                  value={email}
                  disabled={isSubmitting}
                  onChange={(event) => {
                    setEmail(event.target.value);
                    if (errors.email) {
                      setErrors((prev) => ({ ...prev, email: undefined }));
                    }
                    if (submitNotice) setSubmitNotice(null);
                  }}
                  aria-invalid={Boolean(errors.email)}
                  aria-describedby={errors.email ? "register-email-error" : undefined}
                />
              </div>
              {errors.email && (
                <p
                  id="register-email-error"
                  className={
                    "m-0 inline-flex items-center gap-[6px] rounded-none border " +
                    "border-[var(--color-charcoal)] bg-[var(--color-dusty-rose)] px-[9px] " +
                    "py-[6px] font-mono text-[10px] font-semibold leading-[1.35] " +
                    "tracking-[0.04em] text-[var(--color-charcoal)]"
                  }
                  role="alert"
                >
                  <AlertCircle size={12} aria-hidden="true" />
                  <span>{errors.email}</span>
                </p>
              )}
            </div>

            <div className="flex flex-col gap-[7px]">
              <label
                className="font-mono text-[10px] font-bold uppercase leading-none tracking-[0.12em] text-[var(--color-charcoal)]"
                htmlFor="register-password"
              >
                Kata sandi
              </label>
              <div
                className={`${INPUT_SHELL_BASE} ${errors.password ? INPUT_SHELL_ERROR : INPUT_SHELL_DEFAULT_SHADOW}`}
              >
                <span
                  className="pointer-events-none grid h-[46px] flex-[0_0_42px] place-items-center border-r border-[rgba(52,58,54,0.2)] text-[var(--color-muted-on-light)]"
                  aria-hidden="true"
                >
                  <Lock size={16} strokeWidth={1.8} />
                </span>
                <input
                  id="register-password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  placeholder="Buat kata sandi"
                  className={
                    "h-[46px] min-w-0 flex-1 rounded-none border-0 bg-transparent px-3 " +
                    "font-sans text-[13px] font-medium leading-[1.2] " +
                    "text-[var(--color-charcoal)] outline-none placeholder:font-mono " +
                    "placeholder:font-normal " +
                    "placeholder:leading-[1.2] placeholder:tracking-[0.04em] " +
                    "placeholder:text-[var(--color-muted)] placeholder:opacity-80"
                  }
                  value={password}
                  disabled={isSubmitting}
                  onChange={(event) => {
                    setPassword(event.target.value);
                    if (errors.password) {
                      setErrors((prev) => ({ ...prev, password: undefined }));
                    }
                    if (errors.confirmPassword) {
                      setErrors((prev) => ({
                        ...prev,
                        confirmPassword: undefined,
                      }));
                    }
                    if (submitNotice) setSubmitNotice(null);
                  }}
                  aria-invalid={Boolean(errors.password)}
                  aria-describedby="password-strength-checklist"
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

              <div
                id="password-strength-checklist"
                className="rounded-none border border-[var(--color-charcoal)] bg-[var(--color-white)] p-3 shadow-[3px_3px_0_var(--color-charcoal)]"
                aria-live="polite"
              >
                <div className="mb-2 flex items-center justify-between gap-2">
                  <span className="font-sans text-sm font-semibold text-[var(--color-muted-on-light)]">
                    Syarat kata sandi terpenuhi
                  </span>
                  <span className="font-mono text-sm font-bold tabular-nums text-[var(--color-charcoal)]">
                    {strength.passedCount} dari {strength.rules.length}
                  </span>
                </div>
                <div
                  className="relative h-[10px] w-full overflow-hidden rounded-none border border-[var(--color-charcoal)] bg-[var(--color-soft-gray)]"
                  role="progressbar"
                  aria-label="Syarat kata sandi terpenuhi"
                  aria-valuemin={0}
                  aria-valuemax={strength.rules.length}
                  aria-valuenow={strength.passedCount}
                >
                  <div
                    className={`h-full rounded-none transition-[width,background-color] duration-200 ease-out motion-reduce:transition-none ${STRENGTH_BAR_BG[strength.percent]}`}
                    style={{ width: `${strength.percent}%` }}
                  />
                  <div
                    className="pointer-events-none absolute inset-0 grid grid-cols-4"
                    aria-hidden="true"
                  >
                    <span className="border-r border-[rgba(52,58,54,0.55)]" />
                    <span className="border-r border-[rgba(52,58,54,0.55)]" />
                    <span className="border-r border-[rgba(52,58,54,0.55)]" />
                    <span />
                  </div>
                </div>
                <ul className="mt-[10px] mb-0 grid list-none grid-cols-2 gap-x-3 gap-y-[6px] p-0 max-[520px]:grid-cols-1">
                  {strength.rules.map((rule) => (
                    <li
                      key={rule.id}
                      className={`inline-flex items-center gap-[6px] font-sans text-sm leading-relaxed ${
                        rule.passed
                          ? "font-bold text-[var(--color-charcoal)]"
                          : "font-medium text-[var(--color-muted-on-light)]"
                      }`}
                    >
                      <span
                        className={`grid size-4 shrink-0 place-items-center rounded-none border ${
                          rule.passed
                            ? "border-[var(--color-charcoal)] bg-[var(--color-sage)] text-[var(--color-charcoal)]"
                            : "border-[rgba(52,58,54,0.45)] bg-[var(--color-paper)] text-[var(--color-muted-on-light)]"
                        }`}
                        aria-hidden="true"
                      >
                        {rule.passed ? (
                          <Check size={12} strokeWidth={3} />
                        ) : (
                          <Minus size={12} strokeWidth={2.5} />
                        )}
                      </span>
                      <span>{rule.label}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {errors.password && (
                <p
                  className={
                    "m-0 inline-flex items-center gap-[6px] rounded-none border " +
                    "border-[var(--color-charcoal)] bg-[var(--color-dusty-rose)] px-[9px] " +
                    "py-[6px] font-mono text-[10px] font-semibold leading-[1.35] " +
                    "tracking-[0.04em] text-[var(--color-charcoal)]"
                  }
                  role="alert"
                >
                  <AlertCircle size={12} aria-hidden="true" />
                  <span>{errors.password}</span>
                </p>
              )}
            </div>

            <div className="flex flex-col gap-[7px]">
              <label
                className="font-mono text-[10px] font-bold uppercase leading-none tracking-[0.12em] text-[var(--color-charcoal)]"
                htmlFor="register-confirm-password"
              >
                Ulangi kata sandi
              </label>
              <div
                className={`${INPUT_SHELL_BASE} ${
                  confirmMismatch || errors.confirmPassword
                    ? INPUT_SHELL_ERROR
                    : confirmMatch
                      ? INPUT_SHELL_MATCH
                      : INPUT_SHELL_DEFAULT_SHADOW
                }`}
              >
                <span
                  className="pointer-events-none grid h-[46px] flex-[0_0_42px] place-items-center border-r border-[rgba(52,58,54,0.2)] text-[var(--color-muted-on-light)]"
                  aria-hidden="true"
                >
                  <ShieldCheck size={16} strokeWidth={1.8} />
                </span>
                <input
                  id="register-confirm-password"
                  name="confirmPassword"
                  type={showConfirmPassword ? "text" : "password"}
                  autoComplete="new-password"
                  placeholder="Ketik ulang kata sandi"
                  className={
                    "h-[46px] min-w-0 flex-1 rounded-none border-0 bg-transparent px-3 " +
                    "font-sans text-[13px] font-medium leading-[1.2] " +
                    "text-[var(--color-charcoal)] outline-none placeholder:font-mono " +
                    "placeholder:font-normal " +
                    "placeholder:leading-[1.2] placeholder:tracking-[0.04em] " +
                    "placeholder:text-[var(--color-muted)] placeholder:opacity-80"
                  }
                  value={confirmPassword}
                  disabled={isSubmitting}
                  onChange={(event) => {
                    setConfirmPassword(event.target.value);
                    if (errors.confirmPassword) {
                      setErrors((prev) => ({
                        ...prev,
                        confirmPassword: undefined,
                      }));
                    }
                    if (submitNotice) setSubmitNotice(null);
                  }}
                  aria-invalid={confirmMismatch || Boolean(errors.confirmPassword)}
                  aria-describedby={
                    confirmMismatch || errors.confirmPassword
                      ? "register-confirm-feedback"
                      : undefined
                  }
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
                  onClick={() => setShowConfirmPassword((prev) => !prev)}
                  aria-label={
                    showConfirmPassword ? "Sembunyikan konfirmasi kata sandi" : "Tampilkan konfirmasi kata sandi"
                  }
                  aria-pressed={showConfirmPassword}
                >
                  {showConfirmPassword ? (
                    <EyeOff size={16} strokeWidth={1.8} aria-hidden="true" />
                  ) : (
                    <Eye size={16} strokeWidth={1.8} aria-hidden="true" />
                  )}
                </button>
              </div>

              {(confirmMismatch || errors.confirmPassword) && (
                <p
                  id="register-confirm-feedback"
                  className={
                    "m-0 inline-flex items-center gap-[6px] rounded-none border " +
                    "border-[var(--color-charcoal)] bg-[var(--color-dusty-rose)] px-[9px] " +
                    "py-[6px] font-mono text-[10px] font-semibold leading-[1.35] " +
                    "tracking-[0.04em] text-[var(--color-charcoal)]"
                  }
                  role="alert"
                >
                  <AlertCircle size={12} aria-hidden="true" />
                  <span>{errors.confirmPassword ?? "Kata sandi tidak sama."}</span>
                </p>
              )}

              {confirmMatch && !errors.confirmPassword && (
                <p
                  id="register-confirm-feedback"
                  className={
                    "m-0 inline-flex items-center gap-[6px] rounded-none border " +
                    "border-[var(--color-charcoal)] bg-[var(--color-sage)] px-[9px] py-[6px] " +
                    "font-mono text-[10px] font-semibold leading-[1.35] tracking-[0.04em] " +
                    "text-[var(--color-charcoal)]"
                  }
                  role="status"
                >
                  <Check size={12} aria-hidden="true" />
                  <span>Kata sandi cocok.</span>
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
              disabled={isSubmitting || blocked}
            >
              <span
                className={
                  "font-mono flex items-center justify-center w-full text-[12px] font-bold " +
                  "uppercase leading-none tracking-[0.14em] text-[var(--color-charcoal)]"
                }
              >
                {isSubmitting ? "Memproses…" : submitLabel}
              </span>
            </button>

            {submitNotice && (
              <div
                className={`flex items-start gap-[10px] rounded-none border border-[var(--color-charcoal)] px-3 py-[11px] font-mono text-[11px] font-medium leading-[1.45] text-[var(--color-charcoal)] shadow-[3px_3px_0_var(--color-charcoal)] ${NOTICE_BG[submitNotice.tone]}`}
                role={submitNotice.tone === "error" ? "alert" : "status"}
                aria-live="polite"
              >
                {submitNotice.tone === "error" ? (
                  <AlertCircle
                    size={14}
                    strokeWidth={2}
                    aria-hidden="true"
                    className="mt-px shrink-0"
                  />
                ) : submitNotice.tone === "success" ? (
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
                <span>{submitNotice.message}</span>
              </div>
            )}
          </form>
        </div>
      </ScrollRevealMain>

      <AuthBlueprintPanel variant="register" />
    </div>
  );
}
