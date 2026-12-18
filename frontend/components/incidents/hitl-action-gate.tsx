"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  AlertCircle,
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  GitBranch,
  Globe,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
  Sparkles,
  X,
  XCircle,
} from "lucide-react";
import { api } from "@/lib/api-client";
import { extractApiError, getAuthHeaders, type UserRole } from "@/lib/auth";
import { buildCodingAgentFixPrompt } from "@/lib/fix-prompt";
import { formatTimestamp } from "@/lib/incident-ui";
import type {
  ApprovalActionError,
  ApprovalActionsConfig,
  ApprovalExternalRefs,
  ApprovalRequestItem,
  ApprovalStatus,
  IncidentDetail,
} from "./types";

interface HitlActionGateProps {
  incident: IncidentDetail;
  userRole: UserRole;
  onReload: () => void;
}

const APPROVAL_STATUS_STYLE: Record<ApprovalStatus, string> = {
  PENDING: "bg-[var(--color-powder-blue)] text-[var(--color-charcoal)]",
  APPROVED: "bg-[var(--color-sage)] text-[var(--color-charcoal)]",
  EXECUTING: "bg-[var(--color-powder-blue)] text-[var(--color-charcoal)]",
  EXECUTED: "bg-[var(--color-sage)] text-[var(--color-charcoal)]",
  REJECTED: "bg-[var(--color-dusty-rose)] text-[var(--color-charcoal)]",
};

function extractActionErrors(errorObj: unknown): ApprovalActionError[] {
  if (!errorObj || typeof errorObj !== "object") {
    return [];
  }
  const value = (errorObj as { value?: unknown }).value;
  if (!value || typeof value !== "object") {
    return [];
  }
  const list = (value as { actionErrors?: unknown }).actionErrors;
  if (!Array.isArray(list)) {
    return [];
  }
  return list.filter(
    (entry): entry is ApprovalActionError =>
      Boolean(entry) &&
      typeof entry === "object" &&
      typeof (entry as { action?: unknown }).action === "string" &&
      typeof (entry as { error?: unknown }).error === "string",
  );
}

interface HitlWorkspaceInnerProps {
  incident: IncidentDetail;
  approval: ApprovalRequestItem;
  historyApprovals: ApprovalRequestItem[];
  userRole: UserRole;
  onReload: () => void;
}

function HitlWorkspaceInner({
  incident,
  approval,
  historyApprovals,
  userRole,
  onReload,
}: HitlWorkspaceInnerProps) {
  const isTechLead = userRole === "TECH_LEAD";
  const isPending = approval.status === "PENDING";
  const canEdit = isTechLead && isPending;

  const [actionsConfig, setActionsConfig] = useState<ApprovalActionsConfig>(
    approval.actionsConfig,
  );
  const [githubIssueTitle, setGithubIssueTitle] = useState(
    approval.githubIssueTitle,
  );
  const [githubIssueBody, setGithubIssueBody] = useState(
    approval.githubIssueBody,
  );
  const [statusPageDraft, setStatusPageDraft] = useState(
    approval.statusPageDraft,
  );
  const [clientEmailDraft, setClientEmailDraft] = useState(
    approval.clientEmailDraft,
  );
  const [clientEmailRecipient, setClientEmailRecipient] = useState("");

  const [isApproving, setIsApproving] = useState(false);
  const [rejectFormOpen, setRejectFormOpen] = useState(false);
  const [rejectionReason, setRejectionReason] = useState("");
  const [isRejecting, setIsRejecting] = useState(false);

  const [actionErrors, setActionErrors] = useState<ApprovalActionError[]>([]);
  const [liveExternalRefs, setLiveExternalRefs] =
    useState<ApprovalExternalRefs | null>(null);
  const [feedback, setFeedback] = useState<{
    tone: "success" | "info" | "error";
    message: string;
  } | null>(null);

  const [promptPreviewOpen, setPromptPreviewOpen] = useState(false);
  const [promptCopied, setPromptCopied] = useState(false);
  const [promptCopyError, setPromptCopyError] = useState<string | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const hasFixPromptData = Boolean(
    incident.rootCause?.trim() || incident.proposedPatch?.trim(),
  );

  const fixPromptText = useMemo(
    () => (hasFixPromptData ? buildCodingAgentFixPrompt(incident) : ""),
    [hasFixPromptData, incident],
  );

  const handleCopyFixPrompt = async () => {
    setPromptCopyError(null);

    if (
      typeof navigator === "undefined" ||
      !navigator.clipboard ||
      typeof navigator.clipboard.writeText !== "function"
    ) {
      setPromptCopyError(
        "Browser tidak mengizinkan akses clipboard. Buka preview lalu salin teks secara manual.",
      );
      return;
    }

    try {
      await navigator.clipboard.writeText(fixPromptText);
      setPromptCopied(true);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setPromptCopied(false);
        copyTimerRef.current = null;
      }, 2000);
    } catch {
      setPromptCopyError(
        "Akses clipboard diblokir oleh browser. Gunakan Lihat Preview untuk menyalin secara manual.",
      );
    }
  };

  const effectiveExternalRefs = liveExternalRefs ?? approval.externalRefs;
  const isBusy = isApproving || isRejecting;

  const handleApprove = async () => {
    if (!canEdit || isBusy) return;

    const trimmedRecipient = clientEmailRecipient.trim();
    if (trimmedRecipient && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedRecipient)) {
      setFeedback({
        tone: "error",
        message: "Format email penerima klien opsional tidak valid.",
      });
      return;
    }

    setIsApproving(true);
    setFeedback(null);
    setActionErrors([]);

    try {
      const response = await api.api
        .approvals({ id: approval.id })
        .approve.post(
          {
            actionsConfig,
            githubIssueTitle: githubIssueTitle.trim() || undefined,
            githubIssueBody: githubIssueBody.trim() || undefined,
            statusPageDraft: statusPageDraft.trim() || undefined,
            clientEmailDraft: clientEmailDraft.trim() || undefined,
            ...(trimmedRecipient ? { clientEmailRecipient: trimmedRecipient } : {}),
          },
          { headers: getAuthHeaders() },
        );

      if (response.status === 409) {
        setFeedback({
          tone: "info",
          message: extractApiError(
            response.error,
            "Permintaan persetujuan sudah diproses atau sedang dieksekusi.",
          ),
        });
        onReload();
        return;
      }

      if (response.error || !response.data) {
        const failedActions = extractActionErrors(response.error);
        if (failedActions.length > 0) {
          setActionErrors(failedActions);
        }
        setFeedback({
          tone: "error",
          message: extractApiError(
            response.error,
            "Gagal mengeksekusi aksi persetujuan.",
          ),
        });
        onReload();
        return;
      }

      const returnedErrors = (response.data.actionErrors ??
        []) as ApprovalActionError[];
      setActionErrors(returnedErrors);
      setLiveExternalRefs(
        (response.data.externalRefs as ApprovalExternalRefs | undefined) ?? null,
      );

      setFeedback({
        tone: returnedErrors.length > 0 ? "info" : "success",
        message:
          returnedErrors.length > 0
            ? "Persetujuan dieksekusi (status MITIGATED), namun beberapa aksi eksternal mengalami kegagalan parsial."
            : "Persetujuan berhasil dieksekusi. Status insiden berubah menjadi MITIGATED.",
      });
      onReload();
    } catch {
      setFeedback({
        tone: "error",
        message: "Gagal menghubungi server saat mengeksekusi approval.",
      });
    } finally {
      setIsApproving(false);
    }
  };

  const handleRejectSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canEdit || isBusy) return;

    const trimmedReason = rejectionReason.trim();
    if (trimmedReason.length < 3) {
      setFeedback({
        tone: "error",
        message: "Alasan penolakan minimal 3 karakter.",
      });
      return;
    }

    setIsRejecting(true);
    setFeedback(null);

    try {
      const response = await api.api
        .approvals({ id: approval.id })
        .reject.post(
          { rejectionReason: trimmedReason },
          { headers: getAuthHeaders() },
        );

      if (response.status === 409) {
        setFeedback({
          tone: "info",
          message: extractApiError(
            response.error,
            "Permintaan persetujuan sudah diproses sebelumnya.",
          ),
        });
        onReload();
        return;
      }

      if (response.error || !response.data) {
        setFeedback({
          tone: "error",
          message: extractApiError(
            response.error,
            "Gagal menolak permintaan persetujuan.",
          ),
        });
        return;
      }

      setRejectFormOpen(false);
      setRejectionReason("");
      setFeedback({
        tone: "info",
        message:
          "Paket aksi ditolak (status REJECTED). Tim dapat menjalankan Investigasi Ulang.",
      });
      onReload();
    } catch {
      setFeedback({
        tone: "error",
        message: "Gagal menghubungi server saat menolak approval.",
      });
    } finally {
      setIsRejecting(false);
    }
  };

  return (
    <section className="rounded-none border-2 border-[var(--color-charcoal)] bg-[var(--color-powder-blue)] p-4 shadow-[6px_6px_0_var(--color-charcoal)] sm:p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b-2 border-[var(--color-charcoal)] pb-3">
        <div className="flex items-center gap-2.5">
          <ShieldCheck size={18} strokeWidth={2.2} aria-hidden="true" />
          <div>
            <h2 className="m-0 font-mono text-xs font-extrabold uppercase tracking-[0.14em]">
              02 // Human-in-the-Loop (HITL) Action Gate
            </h2>
            <span className="font-mono text-[10px] font-semibold">
              Seluruh write tools (GitHub Issue, Status Page, Resend Email) terkunci hingga disetujui TECH_LEAD
            </span>
          </div>
        </div>

        <span
          className={`rounded-none border-2 border-[var(--color-charcoal)] px-2.5 py-1 font-mono text-[10px] font-extrabold uppercase tracking-[0.1em] ${APPROVAL_STATUS_STYLE[approval.status]}`}
        >
          APPROVAL: {approval.status}
        </span>
      </div>

      {feedback && (
        <div
          role={feedback.tone === "error" ? "alert" : "status"}
          className={`mb-4 flex items-center justify-between gap-3 rounded-none border-2 border-[var(--color-charcoal)] px-3.5 py-2.5 font-mono text-xs font-semibold shadow-[3px_3px_0_var(--color-charcoal)] ${
            feedback.tone === "success"
              ? "bg-[var(--color-sage)]"
              : feedback.tone === "info"
                ? "bg-[var(--color-paper)]"
                : "bg-[var(--color-dusty-rose)]"
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.tone === "success" ? (
              <Check size={14} strokeWidth={2.5} aria-hidden="true" />
            ) : (
              <AlertCircle size={14} aria-hidden="true" />
            )}
            <span>{feedback.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Tutup notifikasi"
            className="grid h-6 w-6 cursor-pointer place-items-center rounded-none border border-[var(--color-charcoal)] bg-[var(--color-white)]"
          >
            <X size={12} />
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[0.9fr_1.3fr_0.85fr]">
        {/* PANEL 1: BUKTI & DIAGNOSIS */}
        <div className="flex flex-col gap-3.5 rounded-none border-2 border-[var(--color-charcoal)] bg-[var(--color-white)] p-4 shadow-[4px_4px_0_var(--color-charcoal)]">
          <div className="flex items-center justify-between border-b border-[var(--color-charcoal)] pb-2 font-mono text-[10px] font-extrabold uppercase tracking-[0.12em]">
            <span>Panel 01 // Bukti & Diagnosis</span>
            <span>{incident.severity}</span>
          </div>

          <div>
            <span className="block font-mono text-[9px] font-bold uppercase tracking-[0.1em] text-[var(--color-muted-on-light)]">
              Root Cause Analysis
            </span>
            <p className="mt-1 mb-0 rounded-none border-l-4 border-[var(--color-charcoal)] bg-[var(--color-paper)] p-3 text-xs leading-relaxed">
              {incident.rootCause ?? "Ringkasan akar masalah belum tersedia."}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-none border border-[var(--color-charcoal)] bg-[var(--color-paper)] p-2.5">
              <span className="block font-mono text-[9px] font-bold uppercase text-[var(--color-muted-on-light)]">
                Confidence
              </span>
              <strong className="mt-0.5 block font-mono text-base font-extrabold">
                {incident.confidence !== null ? `${incident.confidence}%` : "—"}
              </strong>
              <div className="mt-1.5 h-2 w-full border border-[var(--color-charcoal)] bg-[var(--color-soft-gray)]">
                <div
                  className={`h-full ${
                    (incident.confidence ?? 0) < 70
                      ? "bg-[var(--color-dusty-rose)]"
                      : "bg-[var(--color-sage)]"
                  }`}
                  style={{ width: `${Math.min(100, Math.max(0, incident.confidence ?? 0))}%` }}
                />
              </div>
            </div>

            <div className="rounded-none border border-[var(--color-charcoal)] bg-[var(--color-paper)] p-2.5">
              <span className="block font-mono text-[9px] font-bold uppercase text-[var(--color-muted-on-light)]">
                Commit SHA
              </span>
              <strong className="mt-0.5 block font-mono text-sm font-extrabold">
                {incident.commitSha ?? "—"}
              </strong>
              <span className="mt-1 block truncate font-mono text-[10px] text-[var(--color-muted-on-light)]">
                {incident.service ? incident.service.slug : "Tanpa layanan"}
              </span>
            </div>
          </div>

          <div>
            <span className="block font-mono text-[9px] font-bold uppercase tracking-[0.1em] text-[var(--color-muted-on-light)]">
              Proposed Patch / Remediasi
            </span>
            <pre className="mt-1 mb-0 overflow-x-auto whitespace-pre-wrap rounded-none border border-[var(--color-charcoal)] bg-[var(--color-charcoal)] p-3 font-mono text-[11px] leading-relaxed text-[var(--color-paper)]">
              <code>{incident.proposedPatch ?? "Belum ada usulan patch."}</code>
            </pre>
          </div>

          {hasFixPromptData && (
            <div className="rounded-none border border-[var(--color-charcoal)] bg-[var(--color-paper)] p-3 shadow-[3px_3px_0_var(--color-charcoal)]">
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-mono text-[9px] font-extrabold uppercase tracking-[0.1em]">
                  <Sparkles size={11} aria-hidden="true" />
                  <span>Prompt Fix Siap Pakai (Coding Agent)</span>
                </span>
                <span className="font-mono text-[9px] font-semibold uppercase text-[var(--color-muted-on-light)]">
                  READ-ONLY
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopyFixPrompt}
                  className={`inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-none border border-[var(--color-charcoal)] px-2.5 font-mono text-[10px] font-bold uppercase tracking-[0.08em] shadow-[2px_2px_0_var(--color-charcoal)] transition-[transform,box-shadow,background-color] duration-120 ease-out hover:-translate-x-px hover:-translate-y-px hover:shadow-[3px_3px_0_var(--color-charcoal)] motion-reduce:transition-none ${
                    promptCopied
                      ? "bg-[var(--color-sage)]"
                      : "bg-[var(--color-white)] hover:bg-[var(--color-sage)]"
                  }`}
                >
                  {promptCopied ? (
                    <Check size={12} strokeWidth={2.5} aria-hidden="true" />
                  ) : (
                    <Copy size={12} aria-hidden="true" />
                  )}
                  <span>{promptCopied ? "Tersalin!" : "Salin Prompt Fix"}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setPromptPreviewOpen((prev) => !prev)}
                  aria-expanded={promptPreviewOpen}
                  className="inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-none border border-[var(--color-charcoal)] bg-[var(--color-white)] px-2.5 font-mono text-[10px] font-bold uppercase tracking-[0.08em] shadow-[2px_2px_0_var(--color-charcoal)] hover:bg-[var(--color-powder-blue)]"
                >
                  {promptPreviewOpen ? (
                    <EyeOff size={12} aria-hidden="true" />
                  ) : (
                    <Eye size={12} aria-hidden="true" />
                  )}
                  <span>
                    {promptPreviewOpen ? "Sembunyikan Preview" : "Lihat Preview"}
                  </span>
                </button>
              </div>

              {promptCopyError && (
                <p
                  role="alert"
                  className="mt-2 mb-0 flex items-start gap-1.5 rounded-none border border-[var(--color-charcoal)] bg-[var(--color-dusty-rose)] px-2.5 py-1.5 font-mono text-[10px] font-semibold"
                >
                  <AlertCircle size={12} className="mt-0.5 shrink-0" aria-hidden="true" />
                  <span>{promptCopyError}</span>
                </p>
              )}

              {promptPreviewOpen && (
                <pre className="mt-2.5 mb-0 max-h-72 overflow-x-auto overflow-y-auto whitespace-pre-wrap rounded-none border border-[var(--color-charcoal)] bg-[var(--color-white)] p-3 font-mono text-[11px] leading-relaxed text-[var(--color-charcoal)]">
                  <code>{fixPromptText}</code>
                </pre>
              )}
            </div>
          )}
        </div>

        {/* PANEL 2: TOGGLE & EDITOR DRAF */}
        <div className="flex flex-col gap-3.5 rounded-none border-2 border-[var(--color-charcoal)] bg-[var(--color-white)] p-4 shadow-[4px_4px_0_var(--color-charcoal)]">
          <div className="flex items-center justify-between border-b border-[var(--color-charcoal)] pb-2 font-mono text-[10px] font-extrabold uppercase tracking-[0.12em]">
            <span>Panel 02 // Toggle & Draf Aksi Eksternal</span>
            <span>{canEdit ? "EDITABLE" : "READ-ONLY"}</span>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <label
              className={`flex items-center gap-2 rounded-none border border-[var(--color-charcoal)] p-2.5 font-mono text-[10px] font-bold uppercase ${
                actionsConfig.createGithubIssue
                  ? "bg-[var(--color-sage)]"
                  : "bg-[var(--color-paper)]"
              } ${canEdit ? "cursor-pointer" : "opacity-80"}`}
            >
              <input
                type="checkbox"
                checked={actionsConfig.createGithubIssue}
                disabled={!canEdit || isBusy}
                onChange={(e) =>
                  setActionsConfig((prev) => ({
                    ...prev,
                    createGithubIssue: e.target.checked,
                  }))
                }
                className="h-4 w-4 accent-[var(--color-charcoal)]"
              />
              <GitBranch size={12} aria-hidden="true" />
              <span>GitHub Issue</span>
            </label>

            <label
              className={`flex items-center gap-2 rounded-none border border-[var(--color-charcoal)] p-2.5 font-mono text-[10px] font-bold uppercase ${
                actionsConfig.updateStatusPage
                  ? "bg-[var(--color-sage)]"
                  : "bg-[var(--color-paper)]"
              } ${canEdit ? "cursor-pointer" : "opacity-80"}`}
            >
              <input
                type="checkbox"
                checked={actionsConfig.updateStatusPage}
                disabled={!canEdit || isBusy}
                onChange={(e) =>
                  setActionsConfig((prev) => ({
                    ...prev,
                    updateStatusPage: e.target.checked,
                  }))
                }
                className="h-4 w-4 accent-[var(--color-charcoal)]"
              />
              <Globe size={12} aria-hidden="true" />
              <span>Status Page</span>
            </label>

            <label
              className={`flex items-center gap-2 rounded-none border border-[var(--color-charcoal)] p-2.5 font-mono text-[10px] font-bold uppercase ${
                actionsConfig.sendClientEmail
                  ? "bg-[var(--color-sage)]"
                  : "bg-[var(--color-paper)]"
              } ${canEdit ? "cursor-pointer" : "opacity-80"}`}
            >
              <input
                type="checkbox"
                checked={actionsConfig.sendClientEmail}
                disabled={!canEdit || isBusy}
                onChange={(e) =>
                  setActionsConfig((prev) => ({
                    ...prev,
                    sendClientEmail: e.target.checked,
                  }))
                }
                className="h-4 w-4 accent-[var(--color-charcoal)]"
              />
              <Mail size={12} aria-hidden="true" />
              <span>Email Klien</span>
            </label>
          </div>

          <div className="flex flex-col gap-3">
            <div>
              <label
                htmlFor="hitl-gh-title"
                className="mb-1 block font-mono text-[9px] font-bold uppercase tracking-[0.1em]"
              >
                Judul GitHub Issue
              </label>
              <input
                id="hitl-gh-title"
                type="text"
                value={githubIssueTitle}
                readOnly={!canEdit || isBusy}
                onChange={(e) => setGithubIssueTitle(e.target.value)}
                className="h-9 w-full rounded-none border border-[var(--color-charcoal)] bg-[var(--color-paper)] px-2.5 text-xs font-medium outline-none focus:bg-[var(--color-white)] read-only:opacity-80"
              />
            </div>

            <div>
              <label
                htmlFor="hitl-gh-body"
                className="mb-1 block font-mono text-[9px] font-bold uppercase tracking-[0.1em]"
              >
                Isi GitHub Issue (Markdown)
              </label>
              <textarea
                id="hitl-gh-body"
                rows={4}
                value={githubIssueBody}
                readOnly={!canEdit || isBusy}
                onChange={(e) => setGithubIssueBody(e.target.value)}
                className="w-full rounded-none border border-[var(--color-charcoal)] bg-[var(--color-paper)] p-2.5 font-mono text-[11px] leading-relaxed outline-none focus:bg-[var(--color-white)] read-only:opacity-80"
              />
            </div>

            <div>
              <label
                htmlFor="hitl-status-draft"
                className="mb-1 block font-mono text-[9px] font-bold uppercase tracking-[0.1em]"
              >
                Draf Status Page Publik (/status)
              </label>
              <textarea
                id="hitl-status-draft"
                rows={2}
                value={statusPageDraft}
                readOnly={!canEdit || isBusy}
                onChange={(e) => setStatusPageDraft(e.target.value)}
                className="w-full rounded-none border border-[var(--color-charcoal)] bg-[var(--color-paper)] p-2.5 text-xs leading-relaxed outline-none focus:bg-[var(--color-white)] read-only:opacity-80"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label
                  htmlFor="hitl-email-draft"
                  className="mb-1 block font-mono text-[9px] font-bold uppercase tracking-[0.1em]"
                >
                  Draf Email Klien
                </label>
                <textarea
                  id="hitl-email-draft"
                  rows={3}
                  value={clientEmailDraft}
                  readOnly={!canEdit || isBusy}
                  onChange={(e) => setClientEmailDraft(e.target.value)}
                  className="w-full rounded-none border border-[var(--color-charcoal)] bg-[var(--color-paper)] p-2.5 text-xs leading-relaxed outline-none focus:bg-[var(--color-white)] read-only:opacity-80"
                />
              </div>

              <div className="sm:col-span-2">
                <label
                  htmlFor="hitl-email-recipient"
                  className="mb-1 block font-mono text-[9px] font-bold uppercase tracking-[0.1em]"
                >
                  Email Penerima Klien (Opsional — default dari server env)
                </label>
                <input
                  id="hitl-email-recipient"
                  type="email"
                  value={clientEmailRecipient}
                  readOnly={!canEdit || isBusy}
                  onChange={(e) => setClientEmailRecipient(e.target.value)}
                  placeholder="client.demo@triase.demo"
                  className="h-9 w-full rounded-none border border-[var(--color-charcoal)] bg-[var(--color-paper)] px-2.5 font-mono text-xs outline-none focus:bg-[var(--color-white)] read-only:opacity-80"
                />
              </div>
            </div>
          </div>
        </div>

        {/* PANEL 3: KEPUTUSAN & OTORITAS */}
        <div className="flex flex-col justify-between gap-4 rounded-none border-2 border-[var(--color-charcoal)] bg-[var(--color-white)] p-4 shadow-[4px_4px_0_var(--color-charcoal)]">
          <div className="flex flex-col gap-3.5">
            <div className="flex items-center justify-between border-b border-[var(--color-charcoal)] pb-2 font-mono text-[10px] font-extrabold uppercase tracking-[0.12em]">
              <span>Panel 03 // Otoritas Keputusan</span>
              <span>{userRole}</span>
            </div>

            {!isTechLead && (
              <div className="rounded-none border border-[var(--color-charcoal)] bg-[var(--color-paper)] p-3 font-mono text-[11px] leading-relaxed">
                <div className="mb-1 flex items-center gap-1.5 font-bold uppercase">
                  <Lock size={13} aria-hidden="true" />
                  <span>Akses Terkunci (Khusus TECH_LEAD)</span>
                </div>
                <p className="m-0 text-[var(--color-muted-on-light)]">
                  Anda masuk sebagai <strong>DEVELOPER</strong>. Anda dapat memeriksa seluruh bukti dan draf, tetapi eksekusi persetujuan atau penolakan aksi eksternal hanya diizinkan untuk <strong>TECH_LEAD</strong>.
                </p>
              </div>
            )}

            {isPending && (
              <div className="flex flex-col gap-2.5">
                <button
                  type="button"
                  disabled={!isTechLead || isBusy}
                  onClick={handleApprove}
                  className="inline-flex min-h-11 w-full cursor-pointer items-center justify-between rounded-none border-2 border-[var(--color-charcoal)] bg-[var(--color-sage)] px-3.5 font-mono text-[11px] font-extrabold uppercase tracking-[0.1em] shadow-[3px_3px_0_var(--color-charcoal)] transition-[transform,box-shadow,background-color] duration-120 ease-out hover:-translate-x-px hover:-translate-y-px hover:bg-[var(--color-powder-blue)] hover:shadow-[4px_4px_0_var(--color-charcoal)] disabled:translate-x-0 disabled:translate-y-0 disabled:cursor-not-allowed disabled:bg-[var(--color-soft-gray)] disabled:opacity-65 disabled:shadow-none motion-reduce:transition-none"
                >
                  <span>
                    {isApproving
                      ? "Mengeksekusi Aksi..."
                      : "Approve & Eksekusi"}
                  </span>
                  {isApproving ? (
                    <Loader2 size={15} className="animate-spin" aria-hidden="true" />
                  ) : isTechLead ? (
                    <CheckCircle2 size={15} aria-hidden="true" />
                  ) : (
                    <Lock size={14} aria-hidden="true" />
                  )}
                </button>

                <button
                  type="button"
                  disabled={!isTechLead || isBusy}
                  onClick={() => setRejectFormOpen((prev) => !prev)}
                  className="inline-flex min-h-10 w-full cursor-pointer items-center justify-between rounded-none border border-[var(--color-charcoal)] bg-[var(--color-dusty-rose)] px-3.5 font-mono text-[10px] font-bold uppercase tracking-[0.1em] shadow-[2px_2px_0_var(--color-charcoal)] disabled:cursor-not-allowed disabled:bg-[var(--color-soft-gray)] disabled:opacity-65 disabled:shadow-none"
                >
                  <span>Tolak Paket Aksi</span>
                  {isTechLead ? (
                    <XCircle size={14} aria-hidden="true" />
                  ) : (
                    <Lock size={13} aria-hidden="true" />
                  )}
                </button>

                {rejectFormOpen && isTechLead && (
                  <form
                    onSubmit={handleRejectSubmit}
                    className="flex flex-col gap-2 rounded-none border border-[var(--color-charcoal)] bg-[var(--color-paper)] p-3"
                    noValidate
                  >
                    <label
                      htmlFor="hitl-reject-reason"
                      className="font-mono text-[9px] font-bold uppercase tracking-[0.1em]"
                    >
                      Alasan Penolakan (Min. 3 karakter)
                    </label>
                    <textarea
                      id="hitl-reject-reason"
                      rows={3}
                      value={rejectionReason}
                      disabled={isRejecting}
                      onChange={(e) => setRejectionReason(e.target.value)}
                      placeholder="Contoh: Perlu verifikasi ulang korelasi commit sebelum publikasi ke klien..."
                      className="w-full rounded-none border border-[var(--color-charcoal)] bg-[var(--color-white)] p-2 text-xs outline-none"
                    />
                    <div className="flex items-center gap-2">
                      <button
                        type="submit"
                        disabled={isRejecting}
                        className="inline-flex min-h-8 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-none border border-[var(--color-charcoal)] bg-[var(--color-charcoal)] px-3 font-mono text-[10px] font-bold uppercase text-[var(--color-paper)] disabled:cursor-wait disabled:opacity-65"
                      >
                        {isRejecting && (
                          <Loader2 size={12} className="animate-spin" aria-hidden="true" />
                        )}
                        <span>{isRejecting ? "Menolak..." : "Konfirmasi Tolak"}</span>
                      </button>
                      <button
                        type="button"
                        disabled={isRejecting}
                        onClick={() => setRejectFormOpen(false)}
                        className="min-h-8 cursor-pointer rounded-none border border-[var(--color-charcoal)] bg-[var(--color-white)] px-3 font-mono text-[10px] font-bold uppercase"
                      >
                        Batal
                      </button>
                    </div>
                  </form>
                )}
              </div>
            )}

            {approval.status === "REJECTED" && approval.rejectionReason && (
              <div className="rounded-none border border-[var(--color-charcoal)] bg-[var(--color-dusty-rose)] p-3 font-mono text-[11px]">
                <strong className="block uppercase">Alasan Penolakan</strong>
                <p className="mt-1 mb-0">{approval.rejectionReason}</p>
              </div>
            )}

            {effectiveExternalRefs &&
              (effectiveExternalRefs.githubIssueUrl ||
                effectiveExternalRefs.statusUpdateId ||
                effectiveExternalRefs.clientEmailId) && (
                <div className="rounded-none border border-[var(--color-charcoal)] bg-[var(--color-sage)] p-3">
                  <span className="mb-2 block font-mono text-[9px] font-extrabold uppercase tracking-[0.12em]">
                    Bukti Eksekusi Eksternal (External Refs)
                  </span>
                  <ul className="m-0 flex list-none flex-col gap-2 p-0 font-mono text-[11px]">
                    {effectiveExternalRefs.githubIssueUrl && (
                      <li className="flex items-center justify-between gap-2 border-b border-[rgba(52,58,54,0.25)] pb-1.5">
                        <span className="font-bold">GitHub Issue</span>
                        <a
                          href={effectiveExternalRefs.githubIssueUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-bold underline"
                        >
                          <span>
                            #{effectiveExternalRefs.githubIssueNumber ?? "Issue"}
                          </span>
                          <ExternalLink size={11} aria-hidden="true" />
                        </a>
                      </li>
                    )}
                    {effectiveExternalRefs.statusUpdateId && (
                      <li className="flex items-center justify-between gap-2 border-b border-[rgba(52,58,54,0.25)] pb-1.5">
                        <span className="font-bold">Status Update ID</span>
                        <code className="max-w-[130px] truncate">
                          {effectiveExternalRefs.statusUpdateId}
                        </code>
                      </li>
                    )}
                    {effectiveExternalRefs.clientEmailId && (
                      <li className="flex items-center justify-between gap-2">
                        <span className="font-bold">Resend Email ID</span>
                        <code className="max-w-[130px] truncate">
                          {effectiveExternalRefs.clientEmailId}
                        </code>
                      </li>
                    )}
                  </ul>
                </div>
              )}

            {actionErrors.length > 0 && (
              <div
                role="alert"
                className="rounded-none border border-[var(--color-charcoal)] bg-[var(--color-dusty-rose)] p-3"
              >
                <div className="mb-1.5 flex items-center gap-1.5 font-mono text-[10px] font-extrabold uppercase">
                  <AlertTriangle size={12} aria-hidden="true" />
                  <span>Error Parsial Aksi Eksternal</span>
                </div>
                <ul className="m-0 flex list-none flex-col gap-1.5 p-0 font-mono text-[10px]">
                  {actionErrors.map((item) => (
                    <li key={item.action}>
                      <strong>{item.action}:</strong> {item.error}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          <div className="border-t border-[var(--color-soft-gray)] pt-2.5 font-mono text-[10px] text-[var(--color-muted-on-light)]">
            <div className="flex items-center justify-between">
              <span>Dibuat</span>
              <span>{formatTimestamp(approval.createdAt)}</span>
            </div>
            {approval.decidedAt && (
              <div className="mt-1 flex items-center justify-between">
                <span>Diputuskan</span>
                <span>{formatTimestamp(approval.decidedAt)}</span>
              </div>
            )}
          </div>
        </div>
      </div>

      {historyApprovals.length > 0 && (
        <div className="mt-4 rounded-none border border-[var(--color-charcoal)] bg-[var(--color-paper)] p-3">
          <div className="mb-2 flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.1em]">
            <FileText size={12} aria-hidden="true" />
            <span>Riwayat Permintaan Persetujuan Sebelumnya ({historyApprovals.length})</span>
          </div>
          <ul className="m-0 flex list-none flex-col gap-1.5 p-0 font-mono text-[10px]">
            {historyApprovals.map((past) => (
              <li
                key={past.id}
                className="flex flex-wrap items-center justify-between gap-2 border-t border-[rgba(52,58,54,0.16)] pt-1.5"
              >
                <span className="font-bold">
                  [{past.status}] {past.githubIssueTitle}
                </span>
                <span className="text-[var(--color-muted-on-light)]">
                  {past.rejectionReason ?? formatTimestamp(past.decidedAt ?? past.createdAt)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

export function HitlActionGate({
  incident,
  userRole,
  onReload,
}: HitlActionGateProps) {
  if (incident.approvalRequests.length === 0) {
    return null;
  }

  const activeApproval =
    incident.approvalRequests.find((req) => req.status === "PENDING") ??
    incident.approvalRequests[0];

  const historyApprovals = incident.approvalRequests.filter(
    (req) => req.id !== activeApproval.id,
  );

  return (
    <HitlWorkspaceInner
      key={`${activeApproval.id}-${activeApproval.status}`}
      incident={incident}
      approval={activeApproval}
      historyApprovals={historyApprovals}
      userRole={userRole}
      onReload={onReload}
    />
  );
}
