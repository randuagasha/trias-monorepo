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
GitPullRequest,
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
import { DraftPrEditor } from "./draft-pr-editor";
import type {
ApprovalActionError,
ApprovalActionsConfig,
ApprovalExternalRefs,
ApprovalPrDraft,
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
  actionErrors: ApprovalActionError[];
  onActionErrors: (errors: ApprovalActionError[]) => void;
  userRole: UserRole;
  onReload: () => void;
}

function HitlWorkspaceInner({
  incident,
  approval,
  historyApprovals,
  actionErrors,
  onActionErrors,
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
  const [prDraft, setPrDraft] = useState<ApprovalPrDraft | null>(approval.prDraft ?? null);
  const createDraftPr = Boolean(prDraft && actionsConfig.createDraftPr);
  const hasSelectedAction = Boolean(
    actionsConfig.createGithubIssue ||
    actionsConfig.updateStatusPage ||
    actionsConfig.sendClientEmail ||
    createDraftPr
  );
  const [activeDraft, setActiveDraft] = useState(0);
  const [clientEmailRecipient, setClientEmailRecipient] = useState("");

  const [isApproving, setIsApproving] = useState(false);
  const [rejectFormOpen, setRejectFormOpen] = useState(false);
  const [rejectionReason, setRejectionReason] = useState("");
  const [isRejecting, setIsRejecting] = useState(false);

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
    incident.rootCause?.trim() || incident.immediateMitigation?.trim() || incident.proposedPatch?.trim(),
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
        "Clipboard access is unavailable. Open the preview to copy the text.",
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
        "Clipboard access was blocked. Open the preview to copy the text.",
      );
    }
  };

  const effectiveExternalRefs = liveExternalRefs ?? approval.externalRefs;
  const isBusy = isApproving || isRejecting;

  const handleApprove = async () => {
    if (!canEdit || isBusy || !hasSelectedAction) return;

    const trimmedRecipient = clientEmailRecipient.trim();
    if (trimmedRecipient && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedRecipient)) {
      setFeedback({
        tone: "error",
        message: "Enter a valid recipient email address.",
      });
      return;
    }

    setIsApproving(true);
    setFeedback(null);
    onActionErrors([]);

    try {
      const response = await api.api
        .approvals({ id: approval.id })
        .approve.post(
          {
            actionsConfig: { ...actionsConfig, createDraftPr },
            ...(createDraftPr && prDraft ? { prDraft } : {}),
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
            "This approval is already processing or complete.",
          ),
        });
        onReload();
        return;
      }

      if (response.error || !response.data) {
        const failedActions = extractActionErrors(response.error);
        if (failedActions.length > 0) {
          onActionErrors(failedActions);
        }
        setFeedback({
          tone: "error",
          message: extractApiError(
            response.error,
            "Could not execute the approved actions.",
          ),
        });
        onReload();
        return;
      }

      const returnedErrors = (response.data.actionErrors ??
        []) as ApprovalActionError[];
      onActionErrors(returnedErrors);
      setLiveExternalRefs(
        (response.data.externalRefs as ApprovalExternalRefs | undefined) ?? null,
      );

      setFeedback({
        tone: returnedErrors.length > 0 ? "info" : "success",
        message:
          returnedErrors.length > 0
            ? "The incident was mitigated. Some external actions failed."
            : "Approved actions completed. The incident is mitigated.",
      });
      onReload();
    } catch {
      setFeedback({
        tone: "error",
        message: "Could not reach the server to execute the approval.",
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
        message: "The rejection reason must be at least 3 characters.",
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
            "This approval was already processed.",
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
            "Could not reject the approval request.",
          ),
        });
        return;
      }

      setRejectFormOpen(false);
      setRejectionReason("");
      setFeedback({
        tone: "info",
        message:
          "Actions rejected. The team can investigate the incident again.",
      });
      onReload();
    } catch {
      setFeedback({
        tone: "error",
        message: "Could not reach the server to reject the approval.",
      });
    } finally {
      setIsRejecting(false);
    }
  };

  return (
    <section className="rounded-none border border-[var(--color-charcoal)] bg-[var(--color-powder-blue)] p-4 sm:p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-[var(--color-charcoal)] pb-3">
        <div className="flex items-center gap-2.5">
          <ShieldCheck size={18} strokeWidth={2.2} aria-hidden="true" />
          <div>
            <h2 className="m-0 font-mono text-xs font-extrabold uppercase tracking-[0.14em]">
              Review and decide
            </h2>
            <span className="font-mono text-[10px] font-semibold">
              A Tech Lead must approve external actions
            </span>
          </div>
        </div>

        <span
          className={`rounded-none border border-[var(--color-charcoal)] px-2.5 py-1 font-mono text-[10px] font-extrabold uppercase tracking-[0.1em] ${APPROVAL_STATUS_STYLE[approval.status]}`}
        >
          APPROVAL: {approval.status}
        </span>
      </div>

      {feedback && (
        <div
          role={feedback.tone === "error" ? "alert" : "status"}
          className={`mb-4 flex items-center justify-between gap-3 rounded-none border border-[var(--color-charcoal)] px-3.5 py-2.5 font-mono text-xs font-semibold ${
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
            aria-label="Dismiss notification"
            className="grid h-6 w-6 cursor-pointer place-items-center rounded-none border border-[var(--color-charcoal)] bg-[var(--color-white)]"
          >
            <X size={12} />
          </button>
        </div>
      )}

      <div className="grid min-w-0 grid-cols-1 gap-4">
        <div className="flex flex-col gap-3.5 rounded-none border border-[var(--color-charcoal)] bg-[var(--color-white)] p-4">
          <div className="flex items-center justify-between border-b border-[var(--color-charcoal)] pb-2 font-mono text-[10px] font-extrabold uppercase tracking-[0.12em]">
            <span>Diagnosis</span>
            <span>{incident.severity}</span>
          </div>

          <div>
            <span className="block font-mono text-[9px] font-bold uppercase tracking-[0.1em] text-[var(--color-muted-on-light)]">
              Root Cause Analysis
            </span>
            <p className="mt-1 mb-0 rounded-none border-l-4 border-[var(--color-charcoal)] bg-[var(--color-paper)] p-3 text-xs leading-relaxed">
              {incident.rootCause ?? "No root cause summary is available."}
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
              <strong className="mt-0.5 block font-mono text-sm font-extrabold wrap-anywhere">
                {incident.commitSha ?? "—"}
              </strong>
              <span className="mt-1 block truncate font-mono text-[10px] text-[var(--color-muted-on-light)]">
                {incident.service ? incident.service.slug : "Unmapped service"}
              </span>
            </div>
          </div>

          <div className="min-w-0 border border-[var(--color-charcoal)] bg-[var(--color-paper)] p-3">
            <h3 className="font-mono text-[10px] font-bold uppercase tracking-[0.1em]">
              Immediate Mitigation (Containment)
            </h3>
            <p className="mt-1 whitespace-pre-wrap wrap-anywhere text-sm leading-relaxed">
              {incident.immediateMitigation ?? "No containment steps have been proposed."}
            </p>
          </div>

          <div className="min-w-0">
            <span className="block font-mono text-[9px] font-bold uppercase tracking-[0.1em] text-[var(--color-muted-on-light)]">
              Permanent Fix (Proposed Patch)
            </span>
            <pre className="min-w-0 max-w-full mt-1 mb-0 overflow-x-auto whitespace-pre-wrap rounded-none border border-[var(--color-charcoal)] bg-[var(--color-charcoal)] p-3 font-mono text-[11px] leading-relaxed text-[var(--color-paper)]">
              <code>{incident.proposedPatch ?? "No patch has been proposed."}</code>
            </pre>
          </div>

          {hasFixPromptData && (
            <div className="rounded-none border border-[var(--color-charcoal)] bg-[var(--color-paper)] p-3">
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-mono text-[9px] font-extrabold uppercase tracking-[0.1em]">
                  <Sparkles size={11} aria-hidden="true" />
                  <span>Coding Agent Fix Prompt</span>
                </span>
                <span className="font-mono text-[9px] font-semibold uppercase text-[var(--color-muted-on-light)]">
                  READ-ONLY
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopyFixPrompt}
                  className={`inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-none border border-[var(--color-charcoal)] px-2.5 font-mono text-[10px] font-bold uppercase tracking-[0.08em] transition-colors duration-120 ease-out motion-reduce:transition-none ${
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
                  <span>{promptCopied ? "Copied" : "Copy Fix Prompt"}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setPromptPreviewOpen((prev) => !prev)}
                  aria-expanded={promptPreviewOpen}
                  className="inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-none border border-[var(--color-charcoal)] bg-[var(--color-white)] px-2.5 font-mono text-[10px] font-bold uppercase tracking-[0.08em] hover:bg-[var(--color-powder-blue)]"
                >
                  {promptPreviewOpen ? (
                    <EyeOff size={12} aria-hidden="true" />
                  ) : (
                    <Eye size={12} aria-hidden="true" />
                  )}
                  <span>
                    {promptPreviewOpen ? "Hide preview" : "Show preview"}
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
                <pre className="min-w-0 max-w-full mt-2.5 mb-0 max-h-72 overflow-x-auto overflow-y-auto whitespace-pre-wrap rounded-none border border-[var(--color-charcoal)] bg-[var(--color-white)] p-3 font-mono text-[11px] leading-relaxed text-[var(--color-charcoal)]">
                  <code>{fixPromptText}</code>
                </pre>
              )}
            </div>
          )}
        </div>
        <div className="flex flex-col gap-3.5 rounded-none border border-[var(--color-charcoal)] bg-[var(--color-white)] p-4 min-w-0">
          <div className="flex items-center justify-between border-b border-[var(--color-charcoal)] pb-2 font-mono text-[10px] font-extrabold uppercase tracking-[0.12em]">
            <span>External action drafts</span>
            <span>{canEdit ? "EDITABLE" : "READ-ONLY"}</span>
          </div>

          <div className="flex flex-wrap gap-2">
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
              <span>Client Email</span>
            </label>

            <label className={`flex min-w-0 items-start gap-2 border border-[var(--color-charcoal)] p-2.5 font-mono text-[10px] font-bold uppercase ${createDraftPr ? "bg-[var(--color-sage)]" : "bg-[var(--color-paper)]"}`}>
              <input
                type="checkbox"
                checked={createDraftPr}
                disabled={!prDraft || !canEdit || isBusy}
                onChange={(event) => {
                  const checked = event.target.checked;
                  setActionsConfig((current) => ({ ...current, createDraftPr: checked }));
                }}
                className="h-4 w-4 shrink-0 accent-[var(--color-charcoal)]"
              />
              <GitPullRequest size={12} className="mt-0.5 shrink-0" aria-hidden="true" />
              <span>
                Create Draft PR &amp; Regression Test
                <span className="block text-[var(--color-muted-on-light)]">Draft PR · No auto-merge</span>
              </span>
            </label>
          </div>

          <div className="flex flex-wrap gap-1 border-b border-[var(--color-charcoal)]/30" role="tablist" aria-label="Action drafts">
            {["GitHub Issue", "Status Page", "Client Email", "Draft PR & Test"].map((label, index, tabs) => (
              <button
                key={label}
                type="button"
                role="tab"
                id={`draft-tab-${index}`}
                aria-selected={index === activeDraft}
                aria-controls={`draft-panel-${index}`}
                tabIndex={index === activeDraft ? 0 : -1}
                onClick={() => setActiveDraft(index)}
                onKeyDown={(event) => {
                  let nextIndex: number;
                  switch (event.key) {
                    case "ArrowRight": nextIndex = (index + 1) % tabs.length; break;
                    case "ArrowLeft": nextIndex = (index + tabs.length - 1) % tabs.length; break;
                    case "Home": nextIndex = 0; break;
                    case "End": nextIndex = tabs.length - 1; break;
                    default: return;
                  }
                  event.preventDefault();
                  setActiveDraft(nextIndex);
                  event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[nextIndex]?.focus();
                }}
                className="min-h-9 border-b border-transparent px-2.5 text-xs font-semibold aria-selected:border-[var(--color-charcoal)] aria-selected:bg-[var(--color-sage)]"
              >
                {label}
              </button>
            ))}
          </div>
          <div id="draft-panel-0" role="tabpanel" aria-labelledby="draft-tab-0" hidden={activeDraft !== 0}
            className="space-y-3">
            <div>
              <label
                htmlFor="hitl-gh-title"
                className="mb-1 block font-mono text-[9px] font-bold uppercase tracking-[0.1em]"
              >
                Issue title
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
                Issue body (Markdown)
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

          </div>

          <div id="draft-panel-1" role="tabpanel" aria-labelledby="draft-tab-1" hidden={activeDraft !== 1}>
              <label
                htmlFor="hitl-status-draft"
                className="mb-1 block font-mono text-[9px] font-bold uppercase tracking-[0.1em]"
              >
                Public status update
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

          <div id="draft-panel-2" role="tabpanel" aria-labelledby="draft-tab-2" hidden={activeDraft !== 2} className="space-y-3">
              <div className="sm:col-span-2">
                <label
                  htmlFor="hitl-email-draft"
                  className="mb-1 block font-mono text-[9px] font-bold uppercase tracking-[0.1em]"
                >
                  Client email draft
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
                  Recipient email (optional)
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

          <div id="draft-panel-3" role="tabpanel" aria-labelledby="draft-tab-3" hidden={activeDraft !== 3} className="min-w-0">
            {prDraft ? (
              <DraftPrEditor draft={prDraft} readOnly={!canEdit || isBusy} onChange={setPrDraft} />
            ) : (
              <p className="text-sm text-[var(--color-muted-on-light)]">
                No draft PR or regression test is available for this investigation.
              </p>
            )}
          </div>
        </div>
        <div className="flex flex-col justify-between gap-4 rounded-none border border-[var(--color-charcoal)] bg-[var(--color-white)] p-4">
          <div className="flex flex-col gap-3.5">
            <div className="flex items-center justify-between border-b border-[var(--color-charcoal)] pb-2 font-mono text-[10px] font-extrabold uppercase tracking-[0.12em]">
              <span>Decision</span>
              <span>{userRole}</span>
            </div>

            {!isTechLead && (
              <div className="rounded-none border border-[var(--color-charcoal)] bg-[var(--color-paper)] p-3 font-mono text-[11px] leading-relaxed">
                <div className="mb-1 flex items-center gap-1.5 font-bold uppercase">
                  <Lock size={13} aria-hidden="true" />
                  <span>Tech Lead approval required</span>
                </div>
                <p className="m-0 text-[var(--color-muted-on-light)]">
                  You are signed in as <strong>DEVELOPER</strong>. You can review the evidence and drafts. Decisions require <strong>TECH_LEAD</strong>.
                </p>
              </div>
            )}

            {isPending && (
              <div className="flex flex-col gap-2.5">
                <button
                  type="button"
                  disabled={!isTechLead || isBusy || !hasSelectedAction}
                  onClick={handleApprove}
                  className="inline-flex min-h-11 w-full cursor-pointer items-center justify-between rounded-none border border-[var(--color-charcoal)] bg-[var(--color-sage)] px-3.5 font-mono text-[11px] font-extrabold uppercase tracking-[0.1em] transition-colors duration-120 ease-out hover:bg-[var(--color-powder-blue)] disabled:translate-x-0 disabled:translate-y-0 disabled:cursor-not-allowed disabled:bg-[var(--color-soft-gray)] disabled:opacity-65 disabled:shadow-none motion-reduce:transition-none"
                >
                  <span>
                    {isApproving
                      ? "Executing actions…"
                      : "Approve and execute"}
                  </span>
                  {isApproving ? (
                    <Loader2 size={15} className="animate-spin" aria-hidden="true" />
                  ) : isTechLead ? (
                    <CheckCircle2 size={15} aria-hidden="true" />
                  ) : (
                    <Lock size={14} aria-hidden="true" />
                  )}
                </button>

                {isTechLead && !hasSelectedAction && (
                  <p role="status" className="text-xs text-[var(--color-muted-on-light)]">
                    Select at least one remediation action to approve.
                  </p>
                )}

                <button
                  type="button"
                  disabled={!isTechLead || isBusy}
                  onClick={() => setRejectFormOpen((prev) => !prev)}
                  className="inline-flex min-h-10 w-full cursor-pointer items-center justify-between rounded-none border border-[var(--color-charcoal)] bg-[var(--color-dusty-rose)] px-3.5 font-mono text-[10px] font-bold uppercase tracking-[0.1em] disabled:cursor-not-allowed disabled:bg-[var(--color-soft-gray)] disabled:opacity-65 disabled:shadow-none"
                >
                  <span>Reject actions</span>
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
                      Rejection reason (at least 3 characters)
                    </label>
                    <textarea
                      id="hitl-reject-reason"
                      rows={3}
                      value={rejectionReason}
                      disabled={isRejecting}
                      onChange={(e) => setRejectionReason(e.target.value)}
                      placeholder="Explain what the team should verify before resubmitting."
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
                        <span>{isRejecting ? "Rejecting…" : "Confirm rejection"}</span>
                      </button>
                      <button
                        type="button"
                        disabled={isRejecting}
                        onClick={() => setRejectFormOpen(false)}
                        className="min-h-8 cursor-pointer rounded-none border border-[var(--color-charcoal)] bg-[var(--color-white)] px-3 font-mono text-[10px] font-bold uppercase"
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                )}
              </div>
            )}

            {approval.status === "REJECTED" && approval.rejectionReason && (
              <div className="rounded-none border border-[var(--color-charcoal)] bg-[var(--color-dusty-rose)] p-3 font-mono text-[11px]">
                <strong className="block uppercase">Rejection reason</strong>
                <p className="mt-1 mb-0">{approval.rejectionReason}</p>
              </div>
            )}

            {effectiveExternalRefs &&
              (effectiveExternalRefs.githubIssueUrl ||
                effectiveExternalRefs.githubPrUrl ||
                effectiveExternalRefs.statusUpdateId ||
                effectiveExternalRefs.clientEmailId) && (
                <div className="rounded-none border border-[var(--color-charcoal)] bg-[var(--color-sage)] p-3">
                  <span className="mb-2 block font-mono text-[9px] font-extrabold uppercase tracking-[0.12em]">
                    External results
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
                    {effectiveExternalRefs.githubPrUrl && (
                      <li className="min-w-0 border-b border-[var(--color-charcoal)]/25 pb-1.5">
                        <a
                          href={effectiveExternalRefs.githubPrUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-bold underline"
                        >
                          Draft PR{effectiveExternalRefs.githubPrNumber ? ` #${effectiveExternalRefs.githubPrNumber}` : ""}
                          <ExternalLink size={11} aria-hidden="true" />
                        </a>
                        {effectiveExternalRefs.githubPrBranch && (
                          <code className="mt-0.5 block wrap-anywhere">{effectiveExternalRefs.githubPrBranch}</code>
                        )}
                      </li>
                    )}
                    {effectiveExternalRefs.statusUpdateId && (
                      <li className="flex items-center justify-between gap-2 border-b border-[rgba(52,58,54,0.25)] pb-1.5">
                        <span className="font-bold">Status Update ID</span>
                        <code className="max-w-full wrap-anywhere max-w-[130px] truncate">
                          {effectiveExternalRefs.statusUpdateId}
                        </code>
                      </li>
                    )}
                    {effectiveExternalRefs.clientEmailId && (
                      <li className="flex items-center justify-between gap-2">
                        <span className="font-bold">Resend Email ID</span>
                        <code className="max-w-full wrap-anywhere max-w-[130px] truncate">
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
                  <span>Failed external actions</span>
                </div>
                <ul className="m-0 flex list-none flex-col gap-1.5 p-0 font-mono text-[10px]">
                  {actionErrors.map((item) => (
                    <li key={item.action}>
                      <strong>{item.action === "create_draft_pr" ? "Create Draft PR" : item.action}:</strong> {item.error}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          <div className="border-t border-[var(--color-soft-gray)] pt-2.5 font-mono text-[10px] text-[var(--color-muted-on-light)]">
            <div className="flex items-center justify-between">
              <span>Created</span>
              <span>{formatTimestamp(approval.createdAt)}</span>
            </div>
            {approval.decidedAt && (
              <div className="mt-1 flex items-center justify-between">
                <span>Decided</span>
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
            <span>Approval history ({historyApprovals.length})</span>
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
  const [errorsByApproval, setErrorsByApproval] = useState<Record<string, ApprovalActionError[]>>({});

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
      actionErrors={errorsByApproval[activeApproval.id] ?? []}
      onActionErrors={(errors) => setErrorsByApproval((current) => ({ ...current, [activeApproval.id]: errors }))}
      userRole={userRole}
      onReload={onReload}
    />
  );
}
