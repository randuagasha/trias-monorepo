"use client";

import { useMemo, useState, type FormEvent } from "react";
import {
  AlertCircle,
  ArrowRight,
  Check,
  Eye,
  EyeOff,
  Info,
  Lock,
  Mail,
  Minus,
  ShieldCheck,
  User,
} from "lucide-react";
import { AuthBlueprintPanel } from "@/components/auth/auth-blueprint-panel";
import { AuthTopBar } from "@/components/auth/auth-top-bar";
import { evaluatePasswordStrength } from "@/components/auth/password-strength";
import "@/components/auth/auth.css";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface RegisterErrors {
  fullName?: string;
  email?: string;
  password?: string;
  confirmPassword?: string;
}

export function RegisterView() {
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [errors, setErrors] = useState<RegisterErrors>({});
  const [submitNotice, setSubmitNotice] = useState<string | null>(null);

  const strength = useMemo(
    () => evaluatePasswordStrength(password),
    [password],
  );

  const hasConfirmInput = confirmPassword.length > 0;
  const confirmMismatch = hasConfirmInput && confirmPassword !== password;
  const confirmMatch =
    hasConfirmInput && password.length > 0 && confirmPassword === password;

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const nextErrors: RegisterErrors = {};

    if (!fullName.trim()) {
      nextErrors.fullName = "Enter your full name.";
    }
    if (!email.trim() || !EMAIL_PATTERN.test(email.trim())) {
      nextErrors.email = "Enter a valid email address.";
    }
    if (!strength.isValid) {
      nextErrors.password = "Password must satisfy all 4 requirements above.";
    }
    if (!confirmPassword) {
      nextErrors.confirmPassword = "Confirm your password.";
    } else if (confirmPassword !== password) {
      nextErrors.confirmPassword = "Passwords do not match.";
    }

    setErrors(nextErrors);

    if (Object.keys(nextErrors).length > 0) {
      setSubmitNotice(null);
      return;
    }

    setSubmitNotice(
      "Account details validated. Connect the registration endpoint to create this account.",
    );
  };

  return (
    <div className="auth-shell auth-shell--register">
      <main className="auth-form-panel">
        <AuthTopBar actionLabel="Sign In" actionHref="/login" />

        <div className="auth-form-stage">
          <div className="auth-heading-block">
            <p className="auth-eyebrow">
              <span className="auth-eyebrow-rule" aria-hidden="true" />
              <span>OPERATOR PROVISION / 02</span>
            </p>
            <h1 className="auth-heading">JOIN IN.</h1>
            <p className="auth-subheading">
              Register your credentials for TRIASE access.
            </p>
          </div>

          <form className="auth-form" onSubmit={handleSubmit} noValidate>
            <div className="auth-field">
              <label className="auth-label" htmlFor="register-name">
                Full Name
              </label>
              <div
                className={`auth-input-shell${errors.fullName ? " has-error" : ""}`}
              >
                <span className="auth-input-icon" aria-hidden="true">
                  <User size={16} strokeWidth={1.8} />
                </span>
                <input
                  id="register-name"
                  name="fullName"
                  type="text"
                  autoComplete="name"
                  placeholder="Alex Mercer"
                  className="auth-input"
                  value={fullName}
                  onChange={(event) => {
                    setFullName(event.target.value);
                    if (errors.fullName) {
                      setErrors((prev) => ({ ...prev, fullName: undefined }));
                    }
                    if (submitNotice) setSubmitNotice(null);
                  }}
                  aria-invalid={Boolean(errors.fullName)}
                  aria-describedby={
                    errors.fullName ? "register-name-error" : undefined
                  }
                />
              </div>
              {errors.fullName && (
                <p
                  id="register-name-error"
                  className="auth-field-message auth-field-message--error"
                  role="alert"
                >
                  <AlertCircle size={12} aria-hidden="true" />
                  <span>{errors.fullName}</span>
                </p>
              )}
            </div>

            <div className="auth-field">
              <label className="auth-label" htmlFor="register-email">
                Email Address
              </label>
              <div
                className={`auth-input-shell${errors.email ? " has-error" : ""}`}
              >
                <span className="auth-input-icon" aria-hidden="true">
                  <Mail size={16} strokeWidth={1.8} />
                </span>
                <input
                  id="register-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  placeholder="operator@triase.dev"
                  className="auth-input"
                  value={email}
                  onChange={(event) => {
                    setEmail(event.target.value);
                    if (errors.email) {
                      setErrors((prev) => ({ ...prev, email: undefined }));
                    }
                    if (submitNotice) setSubmitNotice(null);
                  }}
                  aria-invalid={Boolean(errors.email)}
                  aria-describedby={
                    errors.email ? "register-email-error" : undefined
                  }
                />
              </div>
              {errors.email && (
                <p
                  id="register-email-error"
                  className="auth-field-message auth-field-message--error"
                  role="alert"
                >
                  <AlertCircle size={12} aria-hidden="true" />
                  <span>{errors.email}</span>
                </p>
              )}
            </div>

            <div className="auth-field">
              <label className="auth-label" htmlFor="register-password">
                Password
              </label>
              <div
                className={`auth-input-shell${errors.password ? " has-error" : ""}`}
              >
                <span className="auth-input-icon" aria-hidden="true">
                  <Lock size={16} strokeWidth={1.8} />
                </span>
                <input
                  id="register-password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  placeholder="Create password"
                  className="auth-input"
                  value={password}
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

              <div
                id="password-strength-checklist"
                className="auth-strength-box"
                aria-live="polite"
              >
                <div className="auth-strength-header">
                  <span className="auth-strength-label">PASSWORD STRENGTH</span>
                  <span className="auth-strength-percent">
                    {strength.percent}%
                  </span>
                </div>
                <div
                  className="auth-strength-track"
                  role="progressbar"
                  aria-label="Password strength"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={strength.percent}
                >
                  <div
                    className={`auth-strength-fill auth-strength-fill--${strength.percent}`}
                    style={{ width: `${strength.percent}%` }}
                  />
                  <div className="auth-strength-ticks" aria-hidden="true">
                    <span />
                    <span />
                    <span />
                    <span />
                  </div>
                </div>
                <ul className="auth-strength-rules">
                  {strength.rules.map((rule) => (
                    <li
                      key={rule.id}
                      className={`auth-strength-rule${rule.passed ? " is-passed" : ""}`}
                    >
                      <span className="auth-rule-mark" aria-hidden="true">
                        {rule.passed ? (
                          <Check size={9} strokeWidth={3} />
                        ) : (
                          <Minus size={9} strokeWidth={2.5} />
                        )}
                      </span>
                      <span>{rule.label}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {errors.password && (
                <p
                  className="auth-field-message auth-field-message--error"
                  role="alert"
                >
                  <AlertCircle size={12} aria-hidden="true" />
                  <span>{errors.password}</span>
                </p>
              )}
            </div>

            <div className="auth-field">
              <label className="auth-label" htmlFor="register-confirm-password">
                Confirm Password
              </label>
              <div
                className={`auth-input-shell${
                  confirmMismatch || errors.confirmPassword
                    ? " has-error"
                    : confirmMatch
                      ? " has-match"
                      : ""
                }`}
              >
                <span className="auth-input-icon" aria-hidden="true">
                  <ShieldCheck size={16} strokeWidth={1.8} />
                </span>
                <input
                  id="register-confirm-password"
                  name="confirmPassword"
                  type={showConfirmPassword ? "text" : "password"}
                  autoComplete="new-password"
                  placeholder="Repeat password"
                  className="auth-input"
                  value={confirmPassword}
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
                  className="auth-input-action"
                  onClick={() => setShowConfirmPassword((prev) => !prev)}
                  aria-label={
                    showConfirmPassword
                      ? "Hide confirm password"
                      : "Show confirm password"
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
                  className="auth-field-message auth-field-message--error"
                  role="alert"
                >
                  <AlertCircle size={12} aria-hidden="true" />
                  <span>
                    {errors.confirmPassword ?? "Passwords do not match."}
                  </span>
                </p>
              )}

              {confirmMatch && !errors.confirmPassword && (
                <p
                  id="register-confirm-feedback"
                  className="auth-field-message auth-field-message--ok"
                  role="status"
                >
                  <Check size={12} aria-hidden="true" />
                  <span>Passwords match.</span>
                </p>
              )}
            </div>

            <button type="submit" className="auth-submit-btn">
              <span>CREATE ACCOUNT</span>
              <ArrowRight size={16} strokeWidth={2.2} aria-hidden="true" />
            </button>

            {submitNotice && (
              <div
                className="auth-status-banner auth-status-banner--info"
                role="status"
                aria-live="polite"
              >
                <Info size={14} strokeWidth={2} aria-hidden="true" />
                <span>{submitNotice}</span>
              </div>
            )}
          </form>
        </div>

        <footer className="auth-panel-foot">
          <span>TRIASE // INCIDENT RESPONSE</span>
          <span>HUMAN AUTHORITY ALWAYS</span>
        </footer>
      </main>

      <AuthBlueprintPanel variant="register" />
    </div>
  );
}
