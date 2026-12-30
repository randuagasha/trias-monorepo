"use client";

import { useState } from "react";
import { BookOpen, ExternalLink, FileDiff } from "lucide-react";
import Link from "next/link";

import { CodePreviewFrame } from "./code-preview-frame";
import type { IncidentDetail } from "./types";

function diffLineColor(line: string): string {
  if (line.startsWith("@@") || line.startsWith("--- ") || line.startsWith("+++ ")) {
    return "text-[var(--color-powder-blue)]";
  }
  if (line.startsWith("+")) return "bg-[var(--color-sage)]/15 text-[var(--color-sage)]";
  if (line.startsWith("-"))
    return "bg-[var(--color-dusty-rose)]/15 text-[var(--color-dusty-rose)]";
  return "";
}

export function GithubEvidence({
  evidence: githubEvidence,
}: {
  evidence: NonNullable<IncidentDetail["githubEvidence"]>;
}) {
  const [wrap, setWrap] = useState(true);

  return (
    <div className="case-evidence-item">
      <h3 className="case-subtitle flex items-center gap-2">
        <FileDiff size={16} aria-hidden="true" />
        Commit yang diduga terkait
      </h3>
      <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
        <span className="min-w-0 wrap-anywhere">{githubEvidence.repository}</span>
        <a
          href={githubEvidence.commitUrl}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`Buka commit ${githubEvidence.shortSha} di GitHub (tab baru)`}
          className={
            "inline-flex items-center gap-1 border border-[var(--color-charcoal)] " +
            "bg-[var(--color-paper)] px-2 py-1 font-mono text-xs font-bold " +
            "hover:underline"
          }
        >
          {githubEvidence.shortSha}
          <ExternalLink size={12} aria-hidden="true" />
        </a>
      </div>
      <p className="mt-2 whitespace-pre-wrap wrap-anywhere text-sm font-semibold">
        {githubEvidence.commitMessage}
      </p>
      <p className="mt-1 wrap-anywhere text-xs text-[var(--color-muted-on-light)]">
        Penulis · {githubEvidence.author}
      </p>
      {githubEvidence.matchedFile && (
        <p className="mt-2 wrap-anywhere text-xs">
          File yang diperiksa · <code>{githubEvidence.matchedFile}</code>
        </p>
      )}
      {githubEvidence.changedFiles.length > 0 && (
        <details className="mt-2 text-xs">
          <summary className="cursor-pointer font-semibold">
            File yang berubah ({githubEvidence.changedFiles.length})
          </summary>
          <ul className="mt-1 space-y-1 pl-4 font-mono">
            {githubEvidence.changedFiles.map((file) => (
              <li key={file} className="wrap-anywhere">
                {file}
              </li>
            ))}
          </ul>
        </details>
      )}
      {githubEvidence.diffSnippet.trim() ? (
        <CodePreviewFrame wrap={wrap} onWrapChange={setWrap}>
          <pre
            tabIndex={0}
            aria-label="Perubahan kode dalam commit"
            className={
              "min-w-0 max-w-full overflow-x-auto border " +
              "border-[var(--color-charcoal)] bg-[var(--color-charcoal)] p-3 font-mono " +
              "text-xs text-[var(--color-paper)]"
            }
          >
            <code className="block min-w-full">
              {githubEvidence.diffSnippet.split(/\r?\n/).map((line, index) => (
                <span key={index} className={`block ${diffLineColor(line)}`}>
                  {line || " "}
                </span>
              ))}
            </code>
          </pre>
        </CodePreviewFrame>
      ) : (
        <p className="mt-3 text-sm text-[var(--color-muted-on-light)]">
          Cuplikan perubahan kode belum tersedia.
        </p>
      )}
    </div>
  );
}

export function RelatedRunbooks({
  runbooks,
}: {
  runbooks: NonNullable<IncidentDetail["matchedRunbooks"]>;
}) {
  return (
    <section className="case-surface" aria-labelledby="related-runbooks-heading">
      <div className="case-section-header">
        <h2
          id="related-runbooks-heading"
          className="case-section-title flex items-center gap-2"
        >
          <BookOpen size={16} aria-hidden="true" />
          Runbook terkait
        </h2>
        <Link className="case-back" href="/runbooks">
          Buka katalog
        </Link>
      </div>
      <p className="case-timeline-note">Kecocokan berdasarkan hasil investigasi.</p>
      <ul className="case-runbooks">
        {runbooks.map((runbook) => (
          <li key={runbook.id} className="case-runbook">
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
              <summary className="cursor-pointer text-xs font-semibold">
                Langkah penanganan
              </summary>
              <p className="mt-2 whitespace-pre-wrap wrap-anywhere">
                {runbook.resolutionSteps}
              </p>
            </details>
          </li>
        ))}
      </ul>
    </section>
  );
}
