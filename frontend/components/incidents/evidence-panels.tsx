import { BookOpen, ExternalLink, FileDiff } from "lucide-react";

import type { IncidentDetail } from "./types";

type EvidencePanelsProps = {
  incident: Pick<IncidentDetail, "githubEvidence" | "matchedRunbooks">;
};

function diffLineColor(line: string): string {
  if (line.startsWith("@@") || line.startsWith("--- ") || line.startsWith("+++ ")) {
    return "text-[var(--color-powder-blue)]";
  }
  if (line.startsWith("+")) return "bg-[var(--color-sage)]/15 text-[var(--color-sage)]";
  if (line.startsWith("-")) return "bg-[var(--color-dusty-rose)]/15 text-[var(--color-dusty-rose)]";
  return "";
}

export function EvidencePanels({ incident }: EvidencePanelsProps) {
  const { githubEvidence, matchedRunbooks } = incident;

  return (
    <>
      {githubEvidence && (
        <section className="min-w-0 border border-[var(--color-charcoal)] bg-white p-4 sm:p-5" aria-labelledby="suspect-commit-heading">
          <h2 id="suspect-commit-heading" className="flex items-center gap-2 text-base font-bold">
            <FileDiff size={16} aria-hidden="true" />
            Suspect Commit Diff
          </h2>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
            <span className="min-w-0 wrap-anywhere">{githubEvidence.repository}</span>
            <a
              href={githubEvidence.commitUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`Open commit ${githubEvidence.shortSha} on GitHub (new tab)`}
              className="inline-flex items-center gap-1 border border-[var(--color-charcoal)] bg-[var(--color-paper)] px-2 py-1 font-mono text-xs font-bold hover:underline"
            >
              {githubEvidence.shortSha}
              <ExternalLink size={12} aria-hidden="true" />
            </a>
          </div>
          <p className="mt-2 whitespace-pre-wrap wrap-anywhere text-sm font-semibold">{githubEvidence.commitMessage}</p>
          <p className="mt-1 wrap-anywhere text-xs text-[var(--color-muted-on-light)]">Author: {githubEvidence.author}</p>
          {githubEvidence.matchedFile && (
            <p className="mt-2 wrap-anywhere text-xs">Matched file: <code>{githubEvidence.matchedFile}</code></p>
          )}
          {githubEvidence.changedFiles.length > 0 && (
            <details className="mt-2 text-xs">
              <summary className="cursor-pointer font-semibold">Changed files ({githubEvidence.changedFiles.length})</summary>
              <ul className="mt-1 space-y-1 pl-4 font-mono">
                {githubEvidence.changedFiles.map((file) => <li key={file} className="wrap-anywhere">{file}</li>)}
              </ul>
            </details>
          )}
          {githubEvidence.diffSnippet.trim() ? (
            <pre
              tabIndex={0}
              aria-label="Commit diff"
              className="mt-3 min-w-0 max-w-full overflow-x-auto border border-[var(--color-charcoal)] bg-[var(--color-charcoal)] p-3 font-mono text-xs text-[var(--color-paper)]"
            >
              <code className="block w-max min-w-full">
                {githubEvidence.diffSnippet.split(/\r?\n/).map((line, index) => (
                  <span key={index} className={`block ${diffLineColor(line)}`}>{line || " "}</span>
                ))}
              </code>
            </pre>
          ) : (
            <p className="mt-3 text-sm text-[var(--color-muted-on-light)]">No diff snippet is available for this commit.</p>
          )}
        </section>
      )}

      {matchedRunbooks && matchedRunbooks.length > 0 && (
        <section className="min-w-0 border border-[var(--color-charcoal)] bg-white p-4 sm:p-5" aria-labelledby="related-runbooks-heading">
          <h2 id="related-runbooks-heading" className="flex items-center gap-2 text-base font-bold">
            <BookOpen size={16} aria-hidden="true" />
            Related Historical Runbooks
          </h2>
          <ul className="mt-3 grid min-w-0 gap-2">
            {matchedRunbooks.map((runbook) => (
              <li key={runbook.id} className="min-w-0 border border-[var(--color-charcoal)] bg-[var(--color-paper)] p-3 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="min-w-0 wrap-anywhere font-semibold">{runbook.title}</h3>
                  {runbook.serviceSlug && (
                    <span className="min-w-0 wrap-anywhere border border-[var(--color-charcoal)] bg-[var(--color-sage)] px-1.5 py-0.5 font-mono text-xs">
                      {runbook.serviceSlug}
                    </span>
                  )}
                </div>
                <p className="mt-2 wrap-anywhere">{runbook.rootCauseSummary}</p>
                <details className="mt-2">
                  <summary className="cursor-pointer text-xs font-semibold">Resolution steps</summary>
                  <p className="mt-2 whitespace-pre-wrap wrap-anywhere">{runbook.resolutionSteps}</p>
                </details>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
