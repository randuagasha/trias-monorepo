import { EmptyState } from "@/components/ui/empty-state";
import { LoadingSkeleton } from "@/components/ui/loading-skeleton";
import { Clock } from "lucide-react";
import { statusMessage } from "@/lib/ui-messages";
import { UPDATE_LABEL, formatTimestamp } from "@/lib/incident-ui";
import type { PublicStatusData, UpdateState } from "./types";

const UPDATE_STATE_STYLE: Record<UpdateState, string> = {
  INVESTIGATING: "bg-[var(--color-dusty-rose)]",
  IDENTIFIED: "bg-[var(--color-powder-blue)]",
  MONITORING: "bg-[var(--color-powder-blue)]",
  RESOLVED: "bg-[var(--color-sage)]",
};

export function StatusTimeline({
  data,
  isLoading,
}: {
  data: PublicStatusData | null;
  isLoading: boolean;
}) {
  return (
    <section>
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 data-scroll-reveal="rise" className="m-0 font-sans text-xl font-bold tracking-tight">
          Kabar terbaru
        </h2>
      </div>

      {isLoading && !data ? (
        <LoadingSkeleton count={1} label="Memuat kabar terbaru" />
      ) : !data || data.updates.length === 0 ? (
        <EmptyState title="Belum ada pembaruan" />
      ) : (
        <ol data-scroll-stagger className="m-0 flex list-none flex-col gap-3 p-0">
          {data.updates.map((update) => (
            <li
              key={update.id}
              id={update.id}
              data-scroll-reveal="rise"
              className="rounded-none border border-[var(--color-charcoal)] bg-[var(--color-white)] p-4"
            >
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  <span
                    className={`rounded-none border border-[var(--color-charcoal)] px-2 py-0.5 text-sm font-semibold wrap-anywhere ${UPDATE_STATE_STYLE[update.state]}`}
                  >
                    {update.state === "IDENTIFIED" && !update.causeConfirmed ? "Pembaruan penanganan" : UPDATE_LABEL[update.state]}
                  </span>
                  {update.serviceName && (
                    <span className="text-sm font-semibold wrap-anywhere text-[var(--color-muted-on-light)]">
                      {update.serviceName}
                    </span>
                  )}
                </div>
                <span className="inline-flex items-center gap-1 font-mono text-[13px] font-semibold text-[var(--color-muted-on-light)]">
                  <Clock size={11} aria-hidden="true" />
                  <span>{formatTimestamp(update.publishedAt)}</span>
                </span>
              </div>
              <h3 className="m-0 text-base font-bold wrap-anywhere">{update.title.replace(/^(Insiden TR-[\w-]+) Telah Dituntaskan$/, "$1 selesai")}</h3>
              <p className="mt-1.5 mb-0 text-[15px] leading-relaxed wrap-anywhere text-[var(--color-muted-on-light)]">
                {statusMessage(update.message)}
              </p>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
