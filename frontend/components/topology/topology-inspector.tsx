import { useWorkspaceAuth } from "@/components/workspace/workspace-shell";
import Link from "next/link";
import { ArrowUpRight, PanelRightClose, PanelRightOpen, X } from "lucide-react";
import type { ServiceItem } from "@/components/services/types";
import type { PublicStatusUpdate } from "@/components/status/types";
import { statusMessage } from "@/lib/ui-messages";
import { UPDATE_LABEL, formatTimestamp } from "@/lib/incident-ui";
import {
  HEALTH_LABEL,
  INCIDENT_STATUS_LABEL,
  type ServiceGroup,
  type TopologyIncident,
  type TopologyRunbook,
  type TopologySelection,
} from "./topology-data";

export function TopologyInspector({
  open,
  onToggle,
  serviceCount,
  linkedIncidents,
  unplacedCount,
  selectedGroup,
  selectedIncident,
  affectedService,
  relatedIncidents,
  runbooks,
  updates,
  contextPending,
  contextUnavailable,
  onSelect,
  onClear,
}: {
  open: boolean;
  onToggle: () => void;
  serviceCount?: number;
  linkedIncidents?: number;
  unplacedCount?: number;
  selectedGroup?: ServiceGroup;
  selectedIncident?: TopologyIncident;
  affectedService?: ServiceItem;
  relatedIncidents: TopologyIncident[];
  runbooks: TopologyRunbook[];
  updates: PublicStatusUpdate[];
  contextPending: boolean;
  contextUnavailable: boolean;
  onSelect: (node: TopologySelection) => void;
  onClear: () => void;
}) {
  const { user } = useWorkspaceAuth();
  const service = selectedGroup?.service;
  const hasSelection = Boolean(service || selectedIncident);
  const Panel = open ? PanelRightClose : PanelRightOpen;
  const toggleLabel = open ? "Ciutkan panel detail" : "Buka panel detail";

  return (
    <aside
      className="topology-inspector"
      id="topology-inspector"
      aria-labelledby="topology-inspector-heading"
      tabIndex={-1}
    >
      <div className="topology-inspector-header">
        <h2 id="topology-inspector-heading">
          {hasSelection ? "Detail pilihan" : "Ringkasan peta"}
        </h2>
        <div className="topology-inspector-actions">
          {open && hasSelection && (
            <button
              type="button"
              className="topology-clear"
              aria-label="Hapus pilihan"
              title="Hapus pilihan"
              onClick={onClear}
            >
              <X size={19} aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            className="topology-canvas-button"
            aria-expanded={open}
            aria-controls="topology-inspector-content"
            aria-label={toggleLabel}
            title={toggleLabel}
            onClick={onToggle}
          >
            <Panel size={17} aria-hidden="true" />
          </button>
        </div>
      </div>
      <p className="sr-only" role="status">
        {service
          ? `Layanan dipilih: ${service.name}`
          : selectedIncident
            ? `Insiden dipilih: ${selectedIncident.code}`
            : "Pilih layanan atau insiden untuk melihat detailnya."}
      </p>
      <div id="topology-inspector-content" hidden={!open}>
        {!hasSelection && (
          <div className="topology-inspector-empty">
            <dl className="topology-overview">
              <div>
                <dt>Layanan pada peta</dt>
                <dd>{serviceCount ?? "—"}</dd>
              </div>
              <div>
                <dt>Insiden terhubung</dt>
                <dd>{linkedIncidents ?? "—"}</dd>
              </div>
              <div>
                <dt>Insiden tanpa layanan di peta</dt>
                <dd>{unplacedCount ?? "—"}</dd>
              </div>
            </dl>
            <p>Pilih layanan atau insiden untuk melihat detailnya.</p>
            {!!unplacedCount && <p>Insiden tidak muncul di peta jika belum terhubung ke layanan aktif.</p>}
          </div>
        )}
        {service && (
          <div className="topology-inspector-body" key={`service-body:${service.id}`}>
            <div className="topology-inspector-identity">
              <span className="topology-label">Layanan</span>
              <h3>{service.name}</h3>
              <code>{service.slug}</code>
            </div>
            <p>{service.description}</p>
            <dl className="topology-facts">
              <div>
                <dt>Kesehatan</dt>
                <dd data-health={service.healthStatus}>{HEALTH_LABEL[service.healthStatus]}</dd>
              </div>
              <div>
                <dt>Prioritas</dt>
                <dd>{service.criticality}</dd>
              </div>
              <div>
                <dt>Endpoint</dt>
                <dd>
                  <code>{service.endpointPath}</code>
                </dd>
              </div>
              <div>
                <dt>Diperbarui</dt>
                <dd>{formatTimestamp(service.updatedAt)}</dd>
              </div>
            </dl>
            <section className="topology-inspector-section" aria-label="Insiden terkait">
              <h4>Insiden terkait</h4>
              {relatedIncidents.length > 0 ? (
                <ul className="topology-records">
                  {relatedIncidents.map((incident) => (
                    <li key={incident.id}>
                      <button
                        type="button"
                        className="topology-record-link"
                        onClick={() => onSelect({ kind: "incident", id: incident.id })}
                      >
                        <span className="topology-label">
                          {incident.code} · {incident.severity}
                        </span>
                        <strong>{incident.title}</strong>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p>
                  {selectedGroup?.totalIncidents === undefined
                    ? "Data insiden belum tersedia."
                    : selectedGroup.totalIncidents
                      ? "Tidak ada insiden yang cocok dengan filter."
                      : "Belum ada insiden tercatat untuk layanan ini."}
                </p>
              )}
            </section>
          </div>
        )}
        {selectedIncident && (
          <div className="topology-inspector-body" key={`incident-body:${selectedIncident.id}`}>
            <div className="topology-inspector-identity">
              <span className="topology-label">{selectedIncident.code}</span>
              <h3>{selectedIncident.title}</h3>
            </div>
            <dl className="topology-facts">
              <div>
                <dt>Tingkat keparahan</dt>
                <dd>{selectedIncident.severity}</dd>
              </div>
              <div>
                <dt>Status</dt>
                <dd>{INCIDENT_STATUS_LABEL[selectedIncident.status]}</dd>
              </div>
              <div>
                <dt>Layanan terdampak</dt>
                <dd>
                  {affectedService ? (
                    <button
                      type="button"
                      className="topology-inline-link"
                      onClick={() => onSelect({ kind: "service", id: affectedService.id })}
                    >
                      {affectedService.name}
                    </button>
                  ) : (
                    (selectedIncident.service?.name ??
                    (selectedIncident.serviceId
                      ? "Referensi layanan tidak tersedia di peta"
                      : "Belum dipetakan"))
                  )}
                </dd>
              </div>
              <div>
                <dt>Dilaporkan</dt>
                <dd>{formatTimestamp(selectedIncident.createdAt)}</dd>
              </div>
            </dl>
            <Link
              className="topology-action topology-action-primary"
              href={`/incidents/${selectedIncident.id}`}
            >
              Buka investigasi <ArrowUpRight size={16} aria-hidden="true" />
            </Link>
          </div>
        )}
        {hasSelection && (
          <div
            className="topology-inspector-context"
            key={service ? `service-context:${service.id}` : `incident-context:${selectedIncident?.id}`}
          >
            {contextPending && <p role="status">Memuat informasi terkait…</p>}
            {contextUnavailable && <p>Sebagian informasi belum tersedia.</p>}
            {runbooks.length > 0 && (
              <section className="topology-inspector-section" aria-label="Runbook terkait">
                <h4>Runbook terkait</h4>
                <ul className="topology-records">
                  {runbooks.map((runbook) => (
                    <li key={runbook.id}>
                      <details>
                        <summary>{runbook.title}</summary>
                        <p>{runbook.rootCauseSummary}</p>
                        <p className="topology-runbook-steps">{runbook.resolutionSteps}</p>
                      </details>
                    </li>
                  ))}
                </ul>
                <Link className="topology-inline-link" href="/runbooks">
                  Buka katalog runbook
                </Link>
              </section>
            )}
            {updates.length > 0 && (
              <section className="topology-inspector-section" aria-label="Pembaruan status terkait">
                <h4>Pembaruan status</h4>
                <ul className="topology-records">
                  {updates.map((update) => (
                    <li key={update.id}>
                      <details>
                        <summary>{update.title}</summary>
                        <p className="topology-label">
                          {UPDATE_LABEL[update.state]} · {formatTimestamp(update.publishedAt)}
                        </p>
                        <p>{statusMessage(update.message)}</p>
                      </details>
                    </li>
                  ))}
                </ul>
                <Link className="topology-inline-link" href={"/status?projectId=" + user.projectId}>
                  Buka status publik
                </Link>
              </section>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}
