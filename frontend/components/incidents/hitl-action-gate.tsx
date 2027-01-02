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
import { SERVICE_HEALTH_LABEL } from "@/components/services/types";
import { api } from "@/lib/api-client";
import { roleLabel, extractApiError, getAuthHeaders, type UserRole } from "@/lib/auth";
import { buildCodingAgentFixPrompt } from "@/lib/fix-prompt";
import { useWorkspaceAuth } from "@/components/workspace/workspace-shell";
import { UPDATE_LABEL, APPROVAL_STATUS_LABEL, FAILED_ACTION_LABEL, formatTimestamp } from "@/lib/incident-ui";
import { PricingCheckPanel } from "./pricing-check";
import { DraftPrEditor } from "./draft-pr-editor";
import { draftTarget } from "./draft-review";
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

const ACTIONS = [
  { key: "createGithubIssue", label: "GitHub Issue", icon: GitBranch },
  { key: "updateStatusPage", label: "Status publik", icon: Globe },
  { key: "sendClientEmail", label: "Email pelanggan", icon: Mail },
  { key: "createDraftPr", label: "Draft PR dan tes", icon: GitPullRequest },
] as const;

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
  const { user } = useWorkspaceAuth();
  const isTechLead = userRole === "TECH_LEAD";
  const isPending = approval.status === "PENDING";
  const canEdit = isTechLead && isPending;

  const [actionsConfig, setActionsConfig] = useState<ApprovalActionsConfig>(
    approval.actionsConfig,
  );
  const [githubIssueTitle, setGithubIssueTitle] = useState(approval.githubIssueTitle);
  const [githubIssueBody, setGithubIssueBody] = useState(approval.githubIssueBody);
  const [phase, setPhase] = useState<NonNullable<ApprovalExternalRefs["statusPageState"]>>("INVESTIGATING");
  const [healthChoice, setHealthChoice] = useState<IncidentDetail["suggestedHealth"]>(null);
  const [statusPageDraft, setStatusPageDraft] = useState(approval.statusPageDraft);
  const [clientEmailDraft, setClientEmailDraft] = useState(approval.clientEmailDraft);
  const [prDraft, setPrDraft] = useState<ApprovalPrDraft | null>(approval.prDraft ?? null);
  const target = prDraft && draftTarget(incident, prDraft.targetFilePath);
  const draftBlocked = !prDraft || (isPending && target?.mismatch);
  const createDraftPr = Boolean(!draftBlocked && actionsConfig.createDraftPr);
  const selected = { ...actionsConfig, createDraftPr };
  const selectedCount = ACTIONS.filter(({ key }) => selected[key]).length;
  const hasSelectedAction = selectedCount > 0;
  const [activeDraft, setActiveDraft] = useState(prDraft ? 3 : 0);
  const [clientEmailRecipient, setClientEmailRecipient] = useState("");

  const [isApproving, setIsApproving] = useState(false);
  const [rejectFormOpen, setRejectFormOpen] = useState(false);
  const [rejectionReason, setRejectionReason] = useState("");
  const [isRejecting, setIsRejecting] = useState(false);

  const [liveExternalRefs, setLiveExternalRefs] = useState<ApprovalExternalRefs | null>(null);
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
    incident.rootCause?.trim() ||
    incident.immediateMitigation?.trim() ||
    incident.proposedPatch?.trim(),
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
      setPromptCopyError("Buka pratinjau untuk menyalin teks secara manual.");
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
      setPromptCopyError("Akses salin diblokir. Buka pratinjau untuk menyalin teks.");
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
        message: "Masukkan email penerima yang valid.",
      });
      return;
    }

    setIsApproving(true);
    setFeedback(null);
    onActionErrors([]);

    try {
      const response = await api.api.approvals({ id: approval.id }).approve.post(
        {
          actionsConfig: selected,
          statusPageState: selected.updateStatusPage ? phase : undefined,
          targetHealth: selected.updateStatusPage && incident.service
            ? healthChoice ?? incident.suggestedHealth ?? undefined
            : undefined,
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
            "Permintaan ini sedang diproses atau sudah selesai.",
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
          message: extractApiError(response.error, "Tindakan yang disetujui gagal dijalankan."),
        });
        onReload();
        return;
      }

      const returnedErrors = (response.data.actionErrors ?? []) as ApprovalActionError[];
      onActionErrors(returnedErrors);
      setLiveExternalRefs(
        (response.data.externalRefs as ApprovalExternalRefs | undefined) ?? null,
      );

      setFeedback({
        tone: returnedErrors.length > 0 ? "info" : "success",
        message:
          returnedErrors.length > 0
            ? "Dampak insiden sudah dikurangi. Beberapa tindakan eksternal gagal."
            : "Tindakan selesai. Dampak insiden sudah dikurangi.",
      });
      onReload();
    } catch {
      setFeedback({
        tone: "error",
        message: "Server tidak dapat dihubungi untuk menjalankan tindakan.",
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
        message: "Masukkan alasan penolakan, minimal 3 karakter.",
      });
      return;
    }

    setIsRejecting(true);
    setFeedback(null);

    try {
      const response = await api.api
        .approvals({ id: approval.id })
        .reject.post({ rejectionReason: trimmedReason }, { headers: getAuthHeaders() });

      if (response.status === 409) {
        setFeedback({
          tone: "info",
          message: extractApiError(response.error, "Permintaan ini sudah diproses."),
        });
        onReload();
        return;
      }

      if (response.error || !response.data) {
        setFeedback({
          tone: "error",
          message: extractApiError(response.error, "Gagal menolak permintaan."),
        });
        return;
      }

      setRejectFormOpen(false);
      setRejectionReason("");
      setFeedback({
        tone: "info",
        message: "Tindakan ditolak. Tim bisa menyelidiki ulang insiden ini.",
      });
      onReload();
    } catch {
      setFeedback({
        tone: "error",
        message: "Server tidak dapat dihubungi untuk menolak permintaan.",
      });
    } finally {
      setIsRejecting(false);
    }
  };

  return (
    <section className="case-decision" aria-labelledby="case-decision-title">
      <div className="case-decision-header">
        <div className="flex items-center gap-2.5">
          <ShieldCheck size={18} strokeWidth={2.2} aria-hidden="true" />
          <div>
            <h2 id="case-decision-title" tabIndex={-1} className="case-section-title">
              Persetujuan tindakan
            </h2>
            <span className="font-mono text-[10px] font-semibold">
              {isPending ? "TRIASE menjalankan tindakan yang disetujui Tech Lead." : "Rincian keputusan Tech Lead dan hasil tindakan."}
            </span>
          </div>
        </div>

        <span
          className={`rounded-none border border-[var(--color-charcoal)] px-2.5 py-1 font-mono text-[10px] font-extrabold uppercase tracking-[0.1em] ${APPROVAL_STATUS_STYLE[approval.status]}`}
        >
          {APPROVAL_STATUS_LABEL[approval.status]}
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
            aria-label="Tutup pemberitahuan"
            className="grid h-6 w-6 cursor-pointer place-items-center rounded-none border border-[var(--color-charcoal)] bg-[var(--color-white)]"
          >
            <X size={12} />
          </button>
        </div>
      )}

      <div className="case-decision-sections">
        {prDraft && target && (
          <div className="draft-target">
            {target.mismatch && (
              <div role="alert" className="draft-warning">
                <AlertTriangle size={18} aria-hidden="true" />
                <div>
                  <strong>File yang diubah berbeda</strong>
                  <p>
                    {target.traceMismatch
                      ? "Draf mengubah file yang berbeda dari lokasi error di stack trace."
                      : "Draf mengubah file yang berbeda dari file yang diperiksa."}
                    {isPending && " Pembuatan Draft PR diblokir. Tolak draf lalu jalankan investigasi ulang."}
                  </p>
                </div>
              </div>
            )}
            <dl>
              <div><dt>Layanan</dt><dd>{incident.service?.name ?? "Belum dipetakan"}</dd></div>
              <div>
                <dt>Stack trace</dt>
                <dd><code>{target.path ?? "Lokasi tidak tersedia"}{target.line && `:${target.line}`}</code></dd>
              </div>
              {target.evidenceMismatch && (
                <div><dt>Investigasi</dt><dd><code>{incident.githubEvidence?.matchedFile}</code></dd></div>
              )}
              <div><dt>Target PR</dt><dd><code>{prDraft.targetFilePath}</code></dd></div>
            </dl>
          </div>
        )}
        <div className="case-decision-drafts">
          <div
            className={
              "flex items-center justify-between border-b " +
              "border-[var(--color-charcoal)] pb-2 font-mono text-[10px] " +
              "font-extrabold uppercase tracking-[0.12em]"
            }
          >
            <h3>{approval.status === "EXECUTED" ? "Lihat draf yang disetujui" : "Tinjau draf"}</h3>
            <span>{canEdit ? "Bisa diedit" : "Hanya baca"}</span>
          </div>

          <div
            className="flex flex-wrap gap-1 border-b border-[var(--color-charcoal)]/30"
            role="tablist"
            aria-label="Draf tindakan"
          >
            {ACTIONS.map(
              ({ label }, index, tabs) => (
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
                      case "ArrowRight":
                        nextIndex = (index + 1) % tabs.length;
                        break;
                      case "ArrowLeft":
                        nextIndex = (index + tabs.length - 1) % tabs.length;
                        break;
                      case "Home":
                        nextIndex = 0;
                        break;
                      case "End":
                        nextIndex = tabs.length - 1;
                        break;
                      default:
                        return;
                    }
                    event.preventDefault();
                    setActiveDraft(nextIndex);
                    event.currentTarget.parentElement
                      ?.querySelectorAll<HTMLButtonElement>('[role="tab"]')
                      [nextIndex]?.focus();
                  }}
                  className={
                    "min-h-9 border-b border-transparent px-2.5 text-xs font-semibold " +
                    "aria-selected:border-[var(--color-charcoal)] " +
                    "aria-selected:bg-[var(--color-sage)]"
                  }
                >
                  {label}
                </button>
              ),
            )}
          </div>
          <div
            id="draft-panel-0"
            role="tabpanel"
            aria-labelledby="draft-tab-0"
            hidden={activeDraft !== 0}
            className="space-y-3"
          >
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
                className={
                  "h-9 w-full rounded-none border border-[var(--color-charcoal)] " +
                  "bg-[var(--color-paper)] px-2.5 text-xs font-medium outline-none " +
                  "focus:bg-[var(--color-white)] read-only:opacity-80"
                }
              />
            </div>

            <div>
              <label
                htmlFor="hitl-gh-body"
                className="mb-1 block font-mono text-[9px] font-bold uppercase tracking-[0.1em]"
              >
                Deskripsi GitHub Issue (Markdown)
              </label>
              <textarea
                id="hitl-gh-body"
                rows={4}
                value={githubIssueBody}
                readOnly={!canEdit || isBusy}
                onChange={(e) => setGithubIssueBody(e.target.value)}
                className={
                  "w-full rounded-none border border-[var(--color-charcoal)] " +
                  "bg-[var(--color-paper)] p-2.5 font-mono text-[11px] leading-relaxed " +
                  "outline-none focus:bg-[var(--color-white)] read-only:opacity-80"
                }
              />
            </div>
          </div>

          <div
            id="draft-panel-1"
            role="tabpanel"
            aria-labelledby="draft-tab-1"
            hidden={activeDraft !== 1}
          >
            <label
              htmlFor="hitl-status-draft"
              className="mb-1 block font-mono text-[9px] font-bold uppercase tracking-[0.1em]"
            >
              Pembaruan status publik
            </label>
            <textarea
              id="hitl-status-draft"
              rows={2}
              value={statusPageDraft}
              readOnly={!canEdit || isBusy}
              onChange={(e) => setStatusPageDraft(e.target.value)}
              className={
                "w-full rounded-none border border-[var(--color-charcoal)] " +
                "bg-[var(--color-paper)] p-2.5 text-xs leading-relaxed outline-none " +
                "focus:bg-[var(--color-white)] read-only:opacity-80"
              }
            />
          </div>

          <div
            id="draft-panel-2"
            role="tabpanel"
            aria-labelledby="draft-tab-2"
            hidden={activeDraft !== 2}
            className="space-y-3"
          >
            <div className="sm:col-span-2">
              <label
                htmlFor="hitl-email-draft"
                className="mb-1 block font-mono text-[9px] font-bold uppercase tracking-[0.1em]"
              >
                Draf email pelanggan
              </label>
              <textarea
                id="hitl-email-draft"
                rows={3}
                value={clientEmailDraft}
                readOnly={!canEdit || isBusy}
                onChange={(e) => setClientEmailDraft(e.target.value)}
                className={
                  "w-full rounded-none border border-[var(--color-charcoal)] " +
                  "bg-[var(--color-paper)] p-2.5 text-xs leading-relaxed outline-none " +
                  "focus:bg-[var(--color-white)] read-only:opacity-80"
                }
              />
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="hitl-email-recipient"
                className="mb-1 block font-mono text-[9px] font-bold uppercase tracking-[0.1em]"
              >
                Email penerima (opsional)
              </label>
              <input
                id="hitl-email-recipient"
                type="email"
                value={clientEmailRecipient}
                readOnly={!canEdit || isBusy}
                onChange={(e) => setClientEmailRecipient(e.target.value)}
                placeholder="klien@perusahaan.com"
                className={
                  "h-9 w-full rounded-none border border-[var(--color-charcoal)] " +
                  "bg-[var(--color-paper)] px-2.5 font-mono text-xs outline-none " +
                  "focus:bg-[var(--color-white)] read-only:opacity-80"
                }
              />
            </div>
          </div>

          <div
            id="draft-panel-3"
            role="tabpanel"
            aria-labelledby="draft-tab-3"
            hidden={activeDraft !== 3}
            className="min-w-0"
          >
            {activeDraft === 3 &&
              effectiveExternalRefs?.githubPrNumber &&
              prDraft?.targetFilePath === "src/services/pricing.ts" && (
                <PricingCheckPanel
                  approvalId={approval.id}
                  prNumber={effectiveExternalRefs.githubPrNumber}
                  initial={effectiveExternalRefs.pricingCheck}
                />
              )}
            {prDraft ? (
              <DraftPrEditor
                approvalId={approval.id}
                draft={prDraft}
                traceError={target?.line && !target.mismatch ? {
                  line: Number(target.line),
                  message: incident.stackTrace?.trim().split("\n", 1)[0] || incident.title,
                } : null}
                readOnly={!canEdit || isBusy}
                onChange={setPrDraft}
              />
            ) : (
              <p className="text-sm text-[var(--color-muted-on-light)]">
                Investigasi ini tidak menghasilkan Draft PR atau tes regresi.
              </p>
            )}
          </div>
        </div>
        <div className="case-decision-checkpoint">
          <div className="flex flex-col gap-3.5">
            <div
              className={
                "flex items-center justify-between border-b " +
                "border-[var(--color-charcoal)] pb-2 font-mono text-[10px] " +
                "font-extrabold uppercase tracking-[0.12em]"
              }
            >
              <h3>{canEdit ? "Pilih tindakan" : "Tindakan"}</h3>
              <span>{roleLabel(userRole)}</span>
            </div>

            {!incident.hasManagedIntegrations && (
              <p>Proyek ini mendukung pembaruan status publik. GitHub dan email pelanggan belum tersedia.</p>
            )}
            <div className="draft-options">
              {ACTIONS.map(({ key, label, icon: Icon }) => (
                <label key={key}>
                  <input
                    type="checkbox"
                    checked={selected[key]}
                    disabled={(!incident.hasManagedIntegrations && key !== "updateStatusPage") || !canEdit || isBusy || (key === "createDraftPr" && draftBlocked)}
                    onChange={(event) => {
                      const checked = event.target.checked;
                      setActionsConfig((current) => ({ ...current, [key]: checked }));
                    }}
                  />
                  <Icon size={14} aria-hidden="true" />
                  {label}
                </label>
              ))}
            </div>

            {isPending && selected.updateStatusPage && (
              <label className="flex min-w-0 flex-col gap-2 text-sm">
                <strong>Tahap penanganan di halaman status</strong>
                <span>Pilih “Penyebab ditemukan” hanya jika tim sudah memastikannya.</span>
                <select
                  className="min-h-11 w-full rounded-md border border-[var(--color-charcoal)] bg-white px-3"
                  value={phase}
                  onChange={(event) => setPhase(event.target.value as typeof phase)}
                  disabled={!canEdit || isBusy}
                >
                  {(["INVESTIGATING", "IDENTIFIED", "MONITORING"] as const).map((state) => (
                    <option key={state} value={state}>{UPDATE_LABEL[state]}</option>
                  ))}
                </select>
              </label>
            )}

            {isPending && selected.updateStatusPage && incident.service && incident.suggestedHealth && (
              <label className="flex flex-col gap-2 text-sm">
                <strong>Status layanan setelah publikasi</strong>
                <span>
                  {incident.service.name} saat ini {SERVICE_HEALTH_LABEL[incident.service.healthStatus].toLowerCase()}.
                  {" "}Saran untuk {incident.severity} — {SERVICE_HEALTH_LABEL[incident.suggestedHealth]}.
                </span>
                <select
                  className="min-h-11 rounded-md border border-[var(--color-charcoal)] bg-white px-3"
                  value={healthChoice ?? incident.suggestedHealth}
                  onChange={(event) => setHealthChoice(event.target.value === "OUTAGE" ? "OUTAGE" : "DEGRADED")}
                  disabled={!canEdit || isBusy}
                >
                  <option value="DEGRADED">Terganggu</option>
                  <option value="OUTAGE">Terhenti</option>
                </select>
              </label>
            )}

            {!isTechLead && isPending && (
              <div className="rounded-none border border-[var(--color-charcoal)] bg-[var(--color-paper)] p-3 font-mono text-[11px] leading-relaxed">
                <div className="mb-1 flex items-center gap-1.5 font-bold uppercase">
                  <Lock size={13} aria-hidden="true" />
                  <span>Menunggu keputusan Tech Lead</span>
                </div>
                <p className="m-0 text-[var(--color-muted-on-light)]">
                  Sebagai Developer, Anda dapat meninjau bukti dan draf tindakan.
                </p>
              </div>
            )}

            {isPending && (
              <div className="flex flex-col gap-2.5">
                {hasSelectedAction && (
                  <p className="text-sm">
                    <strong>{selectedCount} tindakan dipilih.</strong>
                    {createDraftPr && " Merge PR dari GitHub setelah review."}
                  </p>
                )}
                {target?.mismatch && (
                  <p className="draft-warning" role="status">
                    <AlertTriangle size={17} aria-hidden="true" />
                    Draft PR dinonaktifkan karena target file tidak cocok.
                  </p>
                )}
                <button
                  type="button"
                  disabled={!isTechLead || isBusy || !hasSelectedAction}
                  onClick={handleApprove}
                  className="case-button case-button-primary min-h-11 w-full justify-between"
                >
                  <span>{isApproving ? "Menjalankan tindakan…" : "Setujui dan jalankan"}</span>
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
                    Pilih setidaknya satu tindakan untuk disetujui.
                  </p>
                )}

                <button
                  type="button"
                  disabled={!isTechLead || isBusy}
                  onClick={() => setRejectFormOpen((prev) => !prev)}
                  className={
                    "inline-flex min-h-10 w-full cursor-pointer items-center justify-between " +
                    "rounded-none border border-[var(--color-charcoal)] " +
                    "bg-[var(--color-dusty-rose)] px-3.5 font-mono text-[10px] font-bold " +
                    "uppercase tracking-[0.1em] disabled:cursor-not-allowed " +
                    "disabled:bg-[var(--color-soft-gray)] disabled:opacity-65 " +
                    "disabled:shadow-none"
                  }
                >
                  <span>Tolak tindakan</span>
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
                      Alasan penolakan (minimal 3 karakter)
                    </label>
                    <textarea
                      id="hitl-reject-reason"
                      rows={3}
                      value={rejectionReason}
                      disabled={isRejecting}
                      onChange={(e) => setRejectionReason(e.target.value)}
                      placeholder="Jelaskan hal yang perlu diperiksa kembali."
                      className="w-full rounded-none border border-[var(--color-charcoal)] bg-[var(--color-white)] p-2 text-xs outline-none"
                    />
                    <div className="flex items-center gap-2">
                      <button
                        type="submit"
                        disabled={isRejecting}
                        className={
                          "inline-flex min-h-8 flex-1 cursor-pointer items-center justify-center " +
                          "gap-1.5 rounded-none border border-[var(--color-charcoal)] " +
                          "bg-[var(--color-charcoal)] px-3 font-mono text-[10px] font-bold " +
                          "uppercase text-[var(--color-paper)] disabled:cursor-wait " +
                          "disabled:opacity-65"
                        }
                      >
                        {isRejecting && (
                          <Loader2 size={12} className="animate-spin" aria-hidden="true" />
                        )}
                        <span>{isRejecting ? "Menolak…" : "Konfirmasi penolakan"}</span>
                      </button>
                      <button
                        type="button"
                        disabled={isRejecting}
                        onClick={() => setRejectFormOpen(false)}
                        className={
                          "min-h-8 cursor-pointer rounded-none border " +
                          "border-[var(--color-charcoal)] bg-[var(--color-white)] px-3 font-mono " +
                          "text-[10px] font-bold uppercase"
                        }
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
                <strong className="block uppercase">Alasan penolakan</strong>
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
                    Hasil tindakan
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
                          <span>#{effectiveExternalRefs.githubIssueNumber ?? "Issue"}</span>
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
                          Draft PR
                          {effectiveExternalRefs.githubPrNumber
                            ? ` #${effectiveExternalRefs.githubPrNumber}`
                            : ""}
                          <ExternalLink size={11} aria-hidden="true" />
                        </a>
                        {effectiveExternalRefs.githubPrBranch && (
                          <code className="mt-0.5 block wrap-anywhere">
                            {effectiveExternalRefs.githubPrBranch}
                          </code>
                        )}
                      </li>
                    )}
                    {effectiveExternalRefs.publishedHealth && (
                      <li>Status saat publikasi — {SERVICE_HEALTH_LABEL[effectiveExternalRefs.publishedHealth]}</li>
                    )}
                    {effectiveExternalRefs.statusUpdateId && (
                      <li className="grid min-w-0 gap-2">
                        {effectiveExternalRefs.statusPageState && <span>Tahap saat publikasi — {UPDATE_LABEL[effectiveExternalRefs.statusPageState]}</span>}
                        <a className="underline" href={`/status?projectId=${user.projectId}#${effectiveExternalRefs.statusUpdateId}`}>Lihat pembaruan di halaman status</a>
                        <details>
                          <summary className="cursor-pointer">ID pembaruan status</summary>
                          <code className="wrap-anywhere">{effectiveExternalRefs.statusUpdateId}</code>
                        </details>
                      </li>
                    )}
                    {effectiveExternalRefs.clientEmailId && (
                      <li className="flex items-center justify-between gap-2">
                        <span className="font-bold">ID email</span>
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
                  <span>Tindakan yang gagal</span>
                </div>
                <ul className="m-0 flex list-none flex-col gap-1.5 p-0 font-mono text-[10px]">
                  {actionErrors.map((item) => (
                    <li key={item.action}>
                      <strong>
                        {FAILED_ACTION_LABEL[item.action] ?? item.action}:
                      </strong>{" "}
                      {item.error}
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
        {hasFixPromptData && (
          <div className="case-decision-findings">
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-mono text-[9px] font-extrabold uppercase tracking-[0.1em]">
                <Sparkles size={11} aria-hidden="true" />
                <span>Prompt perbaikan kode</span>
              </span>
              <span className="font-mono text-[9px] font-semibold uppercase text-[var(--color-muted-on-light)]">
                Hanya baca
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
                <span>{promptCopied ? "Tersalin" : "Salin prompt"}</span>
              </button>

              <button
                type="button"
                onClick={() => setPromptPreviewOpen((prev) => !prev)}
                aria-expanded={promptPreviewOpen}
                className={
                  "inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-none " +
                  "border border-[var(--color-charcoal)] bg-[var(--color-white)] px-2.5 " +
                  "font-mono text-[10px] font-bold uppercase tracking-[0.08em] " +
                  "hover:bg-[var(--color-powder-blue)]"
                }
              >
                {promptPreviewOpen ? (
                  <EyeOff size={12} aria-hidden="true" />
                ) : (
                  <Eye size={12} aria-hidden="true" />
                )}
                <span>{promptPreviewOpen ? "Tutup pratinjau" : "Lihat pratinjau"}</span>
              </button>
            </div>

            {promptCopyError && (
              <p
                role="alert"
                className={
                  "mt-2 mb-0 flex items-start gap-1.5 rounded-none border " +
                  "border-[var(--color-charcoal)] bg-[var(--color-dusty-rose)] px-2.5 " +
                  "py-1.5 font-mono text-[10px] font-semibold"
                }
              >
                <AlertCircle size={12} className="mt-0.5 shrink-0" aria-hidden="true" />
                <span>{promptCopyError}</span>
              </p>
            )}

            {promptPreviewOpen && (
              <pre
                className={
                  "min-w-0 max-w-full mt-2.5 mb-0 max-h-72 overflow-x-auto overflow-y-auto " +
                  "whitespace-pre-wrap rounded-none border border-[var(--color-charcoal)] " +
                  "bg-[var(--color-white)] p-3 font-mono text-[11px] leading-relaxed " +
                  "text-[var(--color-charcoal)]"
                }
              >
                <code>{fixPromptText}</code>
              </pre>
            )}
          </div>
        )}
      </div>

      {historyApprovals.length > 0 && (
        <div className="mt-4 rounded-none border border-[var(--color-charcoal)] bg-[var(--color-paper)] p-3">
          <div className="mb-2 flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.1em]">
            <FileText size={12} aria-hidden="true" />
            <span>Riwayat persetujuan ({historyApprovals.length})</span>
          </div>
          <ul className="m-0 flex list-none flex-col gap-1.5 p-0 font-mono text-[10px]">
            {historyApprovals.map((past) => (
              <li
                key={past.id}
                className="flex flex-wrap items-center justify-between gap-2 border-t border-[rgba(52,58,54,0.16)] pt-1.5"
              >
                <span className="font-bold">
                  [{APPROVAL_STATUS_LABEL[past.status]}] {past.githubIssueTitle}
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

export function HitlActionGate({ incident, userRole, onReload }: HitlActionGateProps) {
  const [errorsByApproval, setErrorsByApproval] = useState<
    Record<string, ApprovalActionError[]>
  >({});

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
      onActionErrors={(errors) =>
        setErrorsByApproval((current) => ({ ...current, [activeApproval.id]: errors }))
      }
      userRole={userRole}
      onReload={onReload}
    />
  );
}
