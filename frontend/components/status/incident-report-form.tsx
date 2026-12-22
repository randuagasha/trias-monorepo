import { useState, type FormEvent } from "react";
import { AlertCircle, Check, Loader2, MessageSquareWarning, Send } from "lucide-react";
import { api } from "@/lib/api-client";
import { extractApiError } from "@/lib/auth";
import type { PublicService } from "./types";

export function IncidentReportForm({ services }: { services: PublicService[] }) {
  const [reporterName, setReporterName] = useState("");
  const [serviceSlug, setServiceSlug] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [reportError, setReportError] = useState<string | null>(null);
  const [submittedCode, setSubmittedCode] = useState<string | null>(null);

  const handleReportSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSubmitting) return;

    const trimmedName = reporterName.trim();
    const trimmedTitle = title.trim();
    const trimmedDesc = description.trim();

    if (trimmedName.length < 2) {
      setReportError("Your name must be at least 2 characters.");
      return;
    }
    if (trimmedTitle.length < 3) {
      setReportError("The summary must be at least 3 characters.");
      return;
    }
    if (trimmedDesc.length < 5) {
      setReportError("The details must be at least 5 characters.");
      return;
    }

    setIsSubmitting(true);
    setReportError(null);
    setSubmittedCode(null);

    try {
      const response = await api.api.status.report.post({
        reporterName: trimmedName,
        ...(serviceSlug ? { serviceSlug } : {}),
        title: trimmedTitle,
        description: trimmedDesc,
      });

      if (response.status === 429) {
        const retryAfter = response.headers
          ? new Headers(response.headers).get("Retry-After")
          : null;
        const fallback = retryAfter
          ? `Too many reports (429). Try again in ${retryAfter} seconds.`
          : "Report rate limit reached (429). Wait a moment and try again.";
        setReportError(extractApiError(response.error, fallback));
        return;
      }

      if (response.error || !response.data?.incidentCode) {
        setReportError(
          extractApiError(response.error, "Could not submit the incident report."),
        );
        return;
      }

      setSubmittedCode(response.data.incidentCode);
      setReporterName("");
      setServiceSlug("");
      setTitle("");
      setDescription("");
    } catch {
      setReportError("Could not reach the server to submit the report.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <aside className="rounded-none border border-[var(--color-charcoal)] bg-[var(--color-white)] p-5">
      <div className="mb-4 border-b border-[var(--color-charcoal)] pb-3">
        <p className="mb-1 inline-flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--color-muted-on-light)]">
          <MessageSquareWarning size={13} aria-hidden="true" />
          <span>CUSTOMER REPORT</span>
        </p>
        <h2 className="m-0 font-sans text-xl font-extrabold uppercase tracking-[-0.03em]">
          Report an issue
        </h2>
        <p className="mt-1 mb-0 text-xs leading-relaxed text-[var(--color-muted-on-light)]">
          Your report goes directly to the engineering team.
        </p>
      </div>

      {submittedCode && (
        <div
          role="status"
          className="mb-4 flex items-start gap-2.5 rounded-none border border-[var(--color-charcoal)] bg-[var(--color-sage)] p-3"
        >
          <Check size={15} strokeWidth={2.5} className="mt-0.5 shrink-0" aria-hidden="true" />
          <div className="font-mono text-[11px] leading-relaxed">
            <strong className="block uppercase">Report received</strong>
            <span>
              Your incident code{" "}
              <code className="max-w-full wrap-anywhere border border-[var(--color-charcoal)] bg-[var(--color-white)] px-1.5 py-0.5 font-bold">
                {submittedCode}
              </code>
            </span>
          </div>
        </div>
      )}

      {reportError && (
        <div
          role="alert"
          className={
            "mb-4 flex items-start gap-2 rounded-none border " +
            "border-[var(--color-charcoal)] bg-[var(--color-dusty-rose)] p-3 " +
            "font-mono text-[11px] font-semibold"
          }
        >
          <AlertCircle size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
          <span>{reportError}</span>
        </div>
      )}

      <form onSubmit={handleReportSubmit} className="flex flex-col gap-3.5" noValidate>
        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="status-reporter-name"
            className="font-mono text-[10px] font-bold uppercase tracking-[0.1em]"
          >
            Your name
          </label>
          <input
            id="status-reporter-name"
            type="text"
            required
            value={reporterName}
            onChange={(e) => {
              setReporterName(e.target.value);
              if (reportError) setReportError(null);
            }}
            placeholder="e.g. Alex Morgan"
            disabled={isSubmitting}
            className={
              "h-10 rounded-none border border-[var(--color-charcoal)] " +
              "bg-[var(--color-paper)] px-3 text-xs font-medium outline-none " +
              "focus:bg-[var(--color-white)]"
            }
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="status-service-slug"
            className="font-mono text-[10px] font-bold uppercase tracking-[0.1em]"
          >
            Affected service (optional)
          </label>
          <select
            id="status-service-slug"
            value={serviceSlug}
            onChange={(e) => setServiceSlug(e.target.value)}
            disabled={isSubmitting}
            className={
              "h-10 rounded-none border border-[var(--color-charcoal)] " +
              "bg-[var(--color-paper)] px-2.5 font-mono text-[11px] font-semibold " +
              "outline-none focus:bg-[var(--color-white)]"
            }
          >
            <option value="">Not sure / General issue</option>
            {services.map((svc) => (
              <option key={svc.slug} value={svc.slug}>
                {svc.name} ({svc.slug})
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="status-report-title"
            className="font-mono text-[10px] font-bold uppercase tracking-[0.1em]"
          >
            Issue summary
          </label>
          <input
            id="status-report-title"
            type="text"
            required
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              if (reportError) setReportError(null);
            }}
            placeholder="e.g. Could not complete checkout"
            disabled={isSubmitting}
            className={
              "h-10 rounded-none border border-[var(--color-charcoal)] " +
              "bg-[var(--color-paper)] px-3 text-xs font-medium outline-none " +
              "focus:bg-[var(--color-white)]"
            }
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="status-report-desc"
            className="font-mono text-[10px] font-bold uppercase tracking-[0.1em]"
          >
            Issue details
          </label>
          <textarea
            id="status-report-desc"
            rows={4}
            required
            value={description}
            onChange={(e) => {
              setDescription(e.target.value);
              if (reportError) setReportError(null);
            }}
            placeholder="Include the page, error message, and when it happened."
            disabled={isSubmitting}
            className={
              "rounded-none border border-[var(--color-charcoal)] " +
              "bg-[var(--color-paper)] p-3 text-xs font-medium leading-relaxed " +
              "outline-none focus:bg-[var(--color-white)]"
            }
          />
        </div>

        <button
          type="submit"
          disabled={isSubmitting}
          className={
            "mt-1 inline-flex min-h-11 w-full cursor-pointer items-center " +
            "justify-between rounded-none border border-[var(--color-charcoal)] " +
            "bg-[var(--color-sage)] px-4 font-mono text-[11px] font-bold uppercase " +
            "tracking-[0.12em] transition-colors duration-120 ease-out " +
            "hover:bg-[var(--color-powder-blue)] disabled:cursor-wait " +
            "disabled:opacity-65 motion-reduce:transition-none"
          }
        >
          <span>{isSubmitting ? "Submitting…" : "Submit report"}</span>
          {isSubmitting ? (
            <Loader2 size={14} className="motion-safe:animate-spin" aria-hidden="true" />
          ) : (
            <Send size={14} aria-hidden="true" />
          )}
        </button>
      </form>
    </aside>
  );
}
