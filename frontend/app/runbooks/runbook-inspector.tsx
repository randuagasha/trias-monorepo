"use client";

import { useState, type Ref } from "react";
import Link from "next/link";
import { ArrowDown, ArrowLeft, ArrowUpRight, Check, Copy } from "lucide-react";
import { formatTimestamp } from "@/lib/incident-ui";
import type { api } from "@/lib/api-client";

export type Runbook = NonNullable<
  Awaited<ReturnType<typeof api.api.runbooks.get>>["data"]
>["items"][number];

function ResolutionText({ text }: { text: string }) {
  const lines = text.split(/\r?\n(?=[\t ]*\d+[.)][\t ]+)/);
  return (
    <div className="playbook-resolution-text">
      {lines.map((line, index) => {
        const marker = /^([\t ]*\d+[.)])([\t ]+)([\s\S]*)$/.exec(line);
        return marker ? (
          <p key={index} className="playbook-step">
            <span className="playbook-step-number">
              {marker[1]}
              {marker[2]}
            </span>
            <span>{marker[3]}</span>
          </p>
        ) : (
          <p key={index}>{line}</p>
        );
      })}
    </div>
  );
}

export function RunbookInspector({
  runbook,
  headingRef,
  onBack,
}: {
  runbook: Runbook;
  headingRef: Ref<HTMLHeadingElement>;
  onBack: () => void;
}) {
  const [copyStatus, setCopyStatus] = useState<"idle" | "copied" | "error">("idle");
  const serviceLabel = runbook.serviceName ?? runbook.serviceSlug ?? "Open Service Registry";

  async function copyResolution() {
    try {
      await navigator.clipboard.writeText(runbook.resolutionSteps);
      setCopyStatus("copied");
    } catch {
      setCopyStatus("error");
    }
  }

  return (
    <article className="playbook-reader" aria-labelledby="playbook-title">
      <button className="playbook-button playbook-back" type="button" onClick={onBack}>
        <ArrowLeft size={15} aria-hidden="true" /> Back to Library
      </button>
      <header className="playbook-overview">
        <h2 id="playbook-title" tabIndex={-1} ref={headingRef}>
          {runbook.title}
        </h2>
        <dl className="playbook-facts">
          <div>
            <dt>Runbook ID</dt>
            <dd>
              <code>{runbook.id}</code>
            </dd>
          </div>
          <div>
            <dt>Related Service</dt>
            <dd>
              {runbook.serviceId ? (
                <Link href="/services">
                  {serviceLabel}
                  <ArrowUpRight size={12} aria-hidden="true" />
                </Link>
              ) : (
                "No related service"
              )}
              {runbook.serviceSlug && runbook.serviceName && <code>{runbook.serviceSlug}</code>}
            </dd>
          </div>
          <div>
            <dt>Source Incident</dt>
            <dd>
              {runbook.sourceIncidentId ? (
                <Link href={`/incidents/${runbook.sourceIncidentId}`}>
                  {runbook.sourceIncidentCode ?? "Open Incident"}
                  <ArrowUpRight size={12} aria-hidden="true" />
                </Link>
              ) : (
                "No source incident"
              )}
            </dd>
          </div>
          <div>
            <dt>Archived</dt>
            <dd>
              <time dateTime={new Date(runbook.createdAt).toJSON() ?? undefined}>
                {formatTimestamp(runbook.createdAt)}
              </time>
            </dd>
          </div>
        </dl>
        {runbook.resolutionSteps.trim() && (
          <a className="playbook-jump" href="#playbook-resolution">
            <ArrowDown size={15} aria-hidden="true" /> Jump to Resolution
          </a>
        )}
      </header>
      <section className="playbook-section" aria-labelledby="playbook-symptoms">
        <p className="playbook-section-label">02</p>
        <div>
          <h3 id="playbook-symptoms">Symptoms</h3>
          <p>{runbook.symptomPattern}</p>
        </div>
      </section>
      <section className="playbook-section" aria-labelledby="playbook-cause">
        <p className="playbook-section-label">03</p>
        <div>
          <h3 id="playbook-cause">Root Cause</h3>
          <p>{runbook.rootCauseSummary}</p>
        </div>
      </section>
      <section
        className="playbook-resolution playbook-section"
        aria-labelledby="playbook-resolution"
      >
        <p className="playbook-section-label">04</p>
        <div>
          <div className="playbook-resolution-heading">
            <h3 id="playbook-resolution" tabIndex={-1}>
              Resolution
            </h3>
            {runbook.resolutionSteps.trim() && (
              <button className="playbook-button" type="button" onClick={copyResolution}>
                {copyStatus === "copied" ? (
                  <Check size={15} aria-hidden="true" />
                ) : (
                  <Copy size={15} aria-hidden="true" />
                )}
                {copyStatus === "copied" ? "Resolution Copied" : "Copy Resolution"}
              </button>
            )}
          </div>
          <p
            role="status"
            className={copyStatus === "error" ? "playbook-copy-error" : "sr-only"}
          >
            {copyStatus === "copied"
              ? "Resolution text copied."
              : copyStatus === "error"
                ? "Could not copy the resolution. Select and copy the text below."
                : ""}
          </p>
          {runbook.resolutionSteps.trim() ? (
            <ResolutionText text={runbook.resolutionSteps} />
          ) : (
            <p>No resolution recorded.</p>
          )}
        </div>
      </section>
    </article>
  );
}
