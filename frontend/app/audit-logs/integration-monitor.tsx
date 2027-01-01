import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/lib/api-client";
import { getAuthHeaders } from "@/lib/auth";
import { formatTimestamp } from "@/lib/incident-ui";

const labels = { webhook: "Webhook", email: "Email", ai: "AI" };
const integrations = api.api["audit-logs"].integrations;
type Summary = NonNullable<Awaited<ReturnType<typeof integrations.get>>["data"]>;

export function IntegrationMonitor() {
  const [summary, setSummary] = useState<Summary>();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    let loading = false;
    async function refresh() {
      if (loading || document.hidden) return;
      loading = true;
      try {
        const { data, error } = await integrations.get({ headers: getAuthHeaders() });
        if (!active) return;
        if (data && !error) setSummary(data);
        setFailed(!data || Boolean(error));
      } catch {
        if (active) setFailed(true);
      } finally {
        loading = false;
      }
    }
    void refresh();
    const interval = setInterval(refresh, 60_000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      active = false;
      clearInterval(interval);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);

  return (
    <section className="min-w-0 rounded-[var(--radius-panel)] border border-[var(--ledger-rule)] bg-[var(--ledger-sheet)] p-4 sm:p-5" aria-label="Pemantauan integrasi">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-semibold">Kegagalan integrasi</h2>
        <span className="text-sm text-[var(--ledger-muted)]">24 jam terakhir · Diperbarui tiap menit</span>
      </div>
      {failed && <p role="alert" className="mt-2 text-[var(--color-error-text)]">
        Data terbaru belum bisa dimuat. Klik Muat ulang untuk mencoba lagi.
      </p>}
      {!summary && !failed && <p role="status">Memuat pemantauan…</p>}
      {summary && (
        <>
          <dl className="mt-3 grid grid-cols-3 divide-x divide-[var(--ledger-rule)] border-y border-[var(--ledger-rule)] py-3">
            {(["webhook", "email", "ai"] as const).map(channel => (
              <div key={channel} className="flex flex-wrap items-center justify-between gap-x-2 px-2 first:pl-0 last:pr-0 sm:px-5">
                <dt className="text-sm font-medium">{labels[channel]}</dt>
                <dd className={"text-xl font-semibold tabular-nums " + (summary.counts[channel] > 0 ? "text-[var(--color-error-text)]" : "")}>
                  {summary.counts[channel]}
                </dd>
              </div>
            ))}
          </dl>
          {!summary.recoveryConfigured && (
            <p className="mt-3 text-sm text-[var(--color-error-text)]">
              Email pemulihan belum siap. Minta pengelola TRIASE memeriksa pengaturan SMTP dan alamat aplikasi.
            </p>
          )}
          {summary.pending.length > 0 && (
            <div className="mt-3 rounded-md bg-[var(--color-paper)] p-3">
              <h3 className="font-semibold">Investigasi tanpa pembaruan selama lebih dari 10 menit</h3>
              <ul className="mt-1 flex flex-wrap gap-x-5 gap-y-2">
                {summary.pending.map(item => <li key={item.id}>
                  <Link className="font-semibold underline" href={"/incidents/" + item.id}>{item.code}</Link>
                  {" · "}{formatTimestamp(item.since)}
                </li>)}
              </ul>
              {summary.hasMorePending && <Link className="underline" href="/incidents">Lihat semua insiden</Link>}
            </div>
          )}
          {summary.recent.length > 0 ? (
            <details className="mt-3">
              <summary className="cursor-pointer font-semibold text-[var(--color-primary)]">Lihat kegagalan terbaru dan cara menanganinya</summary>
              <ul className="mt-2 divide-y divide-[var(--ledger-rule)]">
                {summary.recent.map((event, index) => (
                  <li key={index} className="grid items-baseline gap-1 py-3 text-sm sm:grid-cols-[5rem_1fr_auto] sm:gap-4">
                    <strong>{labels[event.channel]}</strong>
                    <span>{event.message}{" "}
                      {event.incidentId && <Link className="font-semibold underline" href={"/incidents/" + event.incidentId}>{event.code}</Link>}
                    </span>
                    <span className="text-[var(--ledger-muted)]">{formatTimestamp(event.at)}</span>
                  </li>
                ))}
              </ul>
            </details>
          ) : <p className="mt-3 text-sm text-[var(--ledger-muted)]">Belum ada kegagalan yang tercatat untuk project ini.</p>}
        </>
      )}
    </section>
  );
}
