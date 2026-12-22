"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowLeft, ArrowUpRight, RefreshCw } from "lucide-react";
import type { ApprovalStatus } from "@/components/incidents/types";
import { AlertBanner } from "@/components/ui/alert-banner";
import { EmptyState } from "@/components/ui/empty-state";
import { LoadingSkeleton } from "@/components/ui/loading-skeleton";
import { WorkspaceShell, useWorkspaceAuth } from "@/components/workspace/workspace-shell";
import { api } from "@/lib/api-client";
import { extractApiError, getAuthHeaders } from "@/lib/auth";
import {
  formatTimestamp,
  SEVERITY_BADGE_CLASS,
  type IncidentSeverity,
} from "@/lib/incident-ui";
import "./approval-queue.css";

type ApprovalList = NonNullable<
  Awaited<ReturnType<typeof api.api.approvals.get>>["data"]
>["items"];
type Approval = ApprovalList[number];
type QueueResult = { key: string } & ({ items: ApprovalList } | { error: string });

const STATUS_LABELS: Record<ApprovalStatus, string> = {
  PENDING: "Menunggu",
  APPROVED: "Disetujui",
  EXECUTING: "Dalam eksekusi",
  EXECUTED: "Dieksekusi",
  REJECTED: "Ditolak",
};

const ACTION_LABELS = {
  createGithubIssue: "Buat GitHub Issue",
  createDraftPr: "Buat Draft PR",
  updateStatusPage: "Perbarui status publik",
  sendClientEmail: "Kirim email klien",
} satisfies Partial<Record<keyof NonNullable<Approval["actionsConfig"]>, string>>;

function requestedActions(config: Approval["actionsConfig"]) {
  return (Object.keys(ACTION_LABELS) as Array<keyof typeof ACTION_LABELS>)
    .filter((action) => config?.[action])
    .map((action) => ACTION_LABELS[action]);
}

function ApprovalEntry({ item, actions }: { item: Approval; actions: string[] }) {
  const { incident, service, status, createdAt, decidedAt, decidedByUser } = item;
  const href = `/incidents/${incident.id}${incident.status === "INVESTIGATING" ? "" : "#case-decision-title"}`;

  return (
    <li>
      <Link href={href} className="approval-entry" data-pending={status === "PENDING"}>
        <div className="approval-entry-incident">
          <div className="case-markers">
            <span className="approval-entry-code">{incident.code}</span>
            <span className={`case-marker ${SEVERITY_BADGE_CLASS[incident.severity]}`}>
              {incident.severity}
            </span>
          </div>
          <h3>{incident.title}</h3>
          <p>{service?.name ?? "Layanan belum tercatat"}</p>
        </div>
        <div className="approval-entry-actions">
          <p className="case-label">Aksi yang diajukan</p>
          <p>{actions.length ? actions.join(" · ") : "Rincian aksi belum tercatat"}</p>
        </div>
        <div className="approval-entry-decision">
          <span className="case-marker approval-entry-status">{STATUS_LABELS[status]}</span>
          <p>
            {"Diajukan "}
            <time dateTime={new Date(createdAt).toJSON() ?? undefined}>
              {formatTimestamp(createdAt)}
            </time>
          </p>
          {decidedAt && (
            <p>
              {"Diputuskan "}
              <time dateTime={new Date(decidedAt).toJSON() ?? undefined}>
                {formatTimestamp(decidedAt)}
              </time>
            </p>
          )}
          {decidedByUser && <p>Oleh {decidedByUser.name}</p>}
        </div>
        <span className="approval-entry-open">
          Buka insiden <ArrowUpRight size={15} aria-hidden="true" />
        </span>
      </Link>
    </li>
  );
}

function ApprovalQueueContent() {
  const { demoResetVersion } = useWorkspaceAuth();
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<QueueResult>();
  const [status, setStatus] = useState<ApprovalStatus | "">("");
  const [severity, setSeverity] = useState<IncidentSeverity | "">("");
  const [search, setSearch] = useState("");

  const requestKey = `${demoResetVersion}:${revision}`;
  const current = result?.key === requestKey ? result : undefined;
  const items = current && "items" in current ? current.items : undefined;
  const pending = items?.filter((item) => item.status === "PENDING").length;
  const approved = items?.filter(
    (item) => item.status === "APPROVED" || item.status === "EXECUTED",
  ).length;
  const rejected = items?.filter((item) => item.status === "REJECTED").length;
  const refresh = () => setRevision((value) => value + 1);

  useEffect(() => {
    let active = true;

    async function loadApprovals() {
      try {
        const response = await api.api.approvals.get({ headers: getAuthHeaders() });
        if (!active) return;
        if (response.error || !response.data?.items) {
          setResult({
            key: requestKey,
            error: extractApiError(response.error, "Antrean persetujuan tidak dapat dimuat."),
          });
          return;
        }
        setResult({ key: requestKey, items: response.data.items });
      } catch {
        if (active)
          setResult({ key: requestKey, error: "Server TRIASE tidak dapat dihubungi." });
      }
    }

    void loadApprovals();
    return () => {
      active = false;
    };
  }, [requestKey]);

  const query = search.trim().toLowerCase();
  const matches = items
    ?.filter(
      (item) =>
        (!status || item.status === status) &&
        (!severity || item.incident.severity === severity),
    )
    .map((item) => ({ item, actions: requestedActions(item.actionsConfig) }))
    .filter(
      ({ item, actions }) =>
        !query ||
        [
          item.id,
          item.incident.code,
          item.incident.title,
          item.service?.name,
          item.service?.slug,
          item.decidedByUser?.name,
          ...actions,
        ].some((value) => value?.toLowerCase().includes(query)),
    )
    .sort((a, b) => Number(b.item.status === "PENDING") - Number(a.item.status === "PENDING"));

  function clearFilters() {
    setSearch("");
    setStatus("");
    setSeverity("");
  }

  return (
    <div className="approval-queue">
      <Link href="/incidents" className="approval-back">
        <ArrowLeft size={15} aria-hidden="true" /> Incident Inbox
      </Link>

      <header className="approval-masthead">
        <div className="approval-heading">
          <div data-scroll-reveal="rise">
            <h1>Approval Queue</h1>
            <p>Review pending response decisions across incidents.</p>
          </div>
          <button type="button" className="case-button" onClick={refresh} disabled={!current}>
            <RefreshCw size={15} aria-hidden="true" /> Muat ulang
          </button>
        </div>
        <dl className="approval-metrics" data-scroll-stagger>
          <div data-scroll-reveal="rise">
            <dt>Menunggu persetujuan</dt>
            <dd>{pending ?? "—"}</dd>
          </div>
          <div data-scroll-reveal="rise">
            <dt>
              Disetujui <small>Termasuk yang telah dieksekusi</small>
            </dt>
            <dd>{approved ?? "—"}</dd>
          </div>
          <div data-scroll-reveal="rise">
            <dt>Ditolak</dt>
            <dd>{rejected ?? "—"}</dd>
          </div>
        </dl>
      </header>

      <section aria-labelledby="approval-list-title" aria-busy={!current}>
        <div className="approval-list-heading">
          <h2 id="approval-list-title" data-scroll-reveal="rise">Daftar permintaan</h2>
          {matches && (
            <p className="case-label" role="status">
              {matches.length} dari {items?.length} permintaan
            </p>
          )}
        </div>

        {items && (
          <div className="approval-filters">
            <label>
              <span className="case-label">Cari permintaan</span>
              <input
                type="search"
                className="case-select"
                placeholder="Kode insiden, layanan, atau aksi"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </label>
            <label>
              <span className="case-label">Status persetujuan</span>
              <select
                className="case-select"
                data-filtered={Boolean(status)}
                value={status}
                onChange={(event) => setStatus(event.target.value as ApprovalStatus | "")}
              >
                <option value="">Semua status</option>
                {Object.entries(STATUS_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span className="case-label">Severitas insiden</span>
              <select
                className="case-select"
                data-filtered={Boolean(severity)}
                value={severity}
                onChange={(event) => setSeverity(event.target.value as IncidentSeverity | "")}
              >
                <option value="">Semua severitas</option>
                {Object.keys(SEVERITY_BADGE_CLASS).map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </select>
            </label>
          </div>
        )}

        {!current && <LoadingSkeleton count={3} label="Memuat antrean persetujuan" />}
        {current && "error" in current && (
          <AlertBanner
            action={
              <button type="button" className="case-button" onClick={refresh}>
                Coba lagi
              </button>
            }
          >
            {current.error}
          </AlertBanner>
        )}
        {items?.length === 0 && (
          <EmptyState title="Belum ada permintaan persetujuan">
            Permintaan dari insiden akan muncul di sini saat tersedia.
          </EmptyState>
        )}
        {items && items.length > 0 && matches?.length === 0 && (
          <EmptyState title="Tidak ada permintaan yang cocok">
            <button type="button" className="case-button" onClick={clearFilters}>
              Reset filter
            </button>
          </EmptyState>
        )}
        {!!matches?.length && (
          <ul className="approval-list">
            {matches.map(({ item, actions }) => (
              <ApprovalEntry key={item.id} item={item} actions={actions} />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

export default function ApprovalQueuePage() {
  return (
    <WorkspaceShell>
      <ApprovalQueueContent />
    </WorkspaceShell>
  );
}
