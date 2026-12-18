"use client";

import { useState, type FormEvent } from "react";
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
  User,
  X,
} from "lucide-react";
import { AuthBlueprintPanel } from "@/components/auth/auth-blueprint-panel";
import { AuthTopBar } from "@/components/auth/auth-top-bar";
import "@/components/auth/auth.css";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface StatusNotice {
  tone: "info" | "success" | "error";
  message: string;
}

export function LoginView() {
  const prefersReducedMotion = useReducedMotion();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loginNotice, setLoginNotice] = useState<StatusNotice | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{
    identifier?: string;
    password?: string;
  }>({});

  const [forgotOpen, setForgotOpen] = useState(true);
  const [resetEmail, setResetEmail] = useState("");
  const [resetFeedback, setResetFeedback] = useState<StatusNotice | null>(null);

  const handleLoginSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const nextErrors: { identifier?: string; password?: string } = {};

    if (!identifier.trim()) {
      nextErrors.identifier = "Enter your username or email.";
    }
    if (!password) {
      nextErrors.password = "Enter your password.";
    }

    setFieldErrors(nextErrors);

    if (Object.keys(nextErrors).length > 0) {
      setLoginNotice(null);
      return;
    }

    setLoginNotice({
      tone: "info",
      message: "Credentials validated. Connect the auth endpoint to sign in.",
    });
  };

  const handleResetSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = resetEmail.trim();

    if (!trimmed || !EMAIL_PATTERN.test(trimmed)) {
      setResetFeedback({
        tone: "error",
        message: "Enter a valid email address.",
      });
      return;
    }

    setResetFeedback({
      tone: "success",
      message: `Reset request queued for ${trimmed}.`,
    });
  };

  return (
    <div className="auth-shell auth-shell--login">
      <AuthBlueprintPanel variant="login" />

      <main className="auth-form-panel">
        <AuthTopBar actionLabel="Create An Account" actionHref="/register" />

        <div className="auth-form-stage">
          <div className="auth-heading-block">
            <p className="auth-eyebrow">
              <span className="auth-eyebrow-rule" aria-hidden="true" />
              <span>OPERATOR ACCESS / 01</span>
            </p>
            <h1 className="auth-heading">OH, HI!</h1>
            <p className="auth-subheading">
              Sign in to resume incident investigation.
            </p>
          </div>

          <form className="auth-form" onSubmit={handleLoginSubmit} noValidate>
            <div className="auth-field">
              <label className="auth-label" htmlFor="login-identifier">
                Username or Email
              </label>
              <div
                className={`auth-input-shell${fieldErrors.identifier ? " has-error" : ""}`}
              >
                <span className="auth-input-icon" aria-hidden="true">
                  <User size={16} strokeWidth={1.8} />
                </span>
                <input
                  id="login-identifier"
                  name="identifier"
                  type="text"
                  autoComplete="username"
                  placeholder="operator@triase.dev"
                  className="auth-input"
                  value={identifier}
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
                {identifier.length > 0 && (
                  <button
                    type="button"
                    className="auth-input-action"
                    onClick={() => {
                      setIdentifier("");
                      if (loginNotice) setLoginNotice(null);
                    }}
                    aria-label="Clear username or email"
                  >
                    <X size={15} strokeWidth={2} aria-hidden="true" />
                  </button>
                )}
              </div>
              {fieldErrors.identifier && (
                <p
                  id="login-identifier-error"
                  className="auth-field-message auth-field-message--error"
                  role="alert"
                >
                  <AlertCircle size={12} aria-hidden="true" />
                  <span>{fieldErrors.identifier}</span>
                </p>
              )}
            </div>

            <div className="auth-field">
              <label className="auth-label" htmlFor="login-password">
                Password
              </label>
              <div
                className={`auth-input-shell${fieldErrors.password ? " has-error" : ""}`}
              >
                <span className="auth-input-icon" aria-hidden="true">
                  <Lock size={16} strokeWidth={1.8} />
                </span>
                <input
                  id="login-password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  placeholder="Enter password"
                  className="auth-input"
                  value={password}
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
                  aria-describedby={
                    fieldErrors.password ? "login-password-error" : undefined
                  }
                />
                <button
                  type="button"
                  className="auth-input-action"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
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
                  className="auth-field-message auth-field-message--error"
                  role="alert"
                >
                  <AlertCircle size={12} aria-hidden="true" />
                  <span>{fieldErrors.password}</span>
                </p>
              )}
            </div>

            <button type="submit" className="auth-submit-btn">
              <span>SIGN IN</span>
              <ArrowRight size={16} strokeWidth={2.2} aria-hidden="true" />
            </button>

            {loginNotice && (
              <div
                className={`auth-status-banner auth-status-banner--${loginNotice.tone}`}
                role="status"
                aria-live="polite"
              >
                <Info size={14} strokeWidth={2} aria-hidden="true" />
                <span>{loginNotice.message}</span>
              </div>
            )}
          </form>

          <div className="auth-forgot-wrap">
            <AnimatePresence initial={false}>
              {forgotOpen && (
                <motion.div
                  id="forgot-password-panel"
                  className="auth-forgot-card"
                  initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={
                    prefersReducedMotion ? undefined : { opacity: 0, y: 4 }
                  }
                  transition={{ duration: 0.16, ease: "easeOut" }}
                >
                  <div className="auth-forgot-head">
                    <span className="auth-forgot-tag">PASSWORD RECOVERY</span>
                  </div>
                  <p className="auth-forgot-copy">
                    Enter your email and we&apos;ll send you the reset link.
                  </p>
                  <form
                    className="auth-forgot-form"
                    onSubmit={handleResetSubmit}
                    noValidate
                  >
                    <div className="auth-forgot-input-shell">
                      <span className="auth-forgot-at" aria-hidden="true">
                        <AtSign size={14} strokeWidth={2} />
                      </span>
                      <input
                        type="email"
                        name="resetEmail"
                        aria-label="Recovery email address"
                        placeholder="you@domain.com"
                        className="auth-forgot-input"
                        value={resetEmail}
                        onChange={(event) => {
                          setResetEmail(event.target.value);
                          if (resetFeedback) setResetFeedback(null);
                        }}
                      />
                    </div>
                    <button type="submit" className="auth-reset-btn">
                      RESET
                    </button>
                  </form>
                  {resetFeedback && (
                    <p
                      className={`auth-field-message auth-field-message--${resetFeedback.tone === "error" ? "error" : "ok"} auth-forgot-feedback`}
                      role={resetFeedback.tone === "error" ? "alert" : "status"}
                    >
                      {resetFeedback.tone === "error" ? (
                        <AlertCircle size={12} aria-hidden="true" />
                      ) : (
                        <Check size={12} aria-hidden="true" />
                      )}
                      <span>{resetFeedback.message}</span>
                    </p>
                  )}
                </motion.div>
              )}
            </AnimatePresence>

            <button
              type="button"
              className="auth-forgot-toggle"
              aria-expanded={forgotOpen}
              aria-controls="forgot-password-panel"
              onClick={() => setForgotOpen((prev) => !prev)}
            >
              Forgot password?
            </button>
          </div>
        </div>

        <footer className="auth-panel-foot">
          <span>TRIASE // INCIDENT RESPONSE</span>
          <span>HUMAN AUTHORITY ALWAYS</span>
        </footer>
      </main>
    </div>
  );
}
