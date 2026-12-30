"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowUpRight, Check, Copy, Link2, Users, Webhook } from "lucide-react";
import { WorkspaceShell, useWorkspaceAuth } from "@/components/workspace/workspace-shell";
import { api } from "@/lib/api-client";
import { extractApiError, getAuthHeaders, roleLabel } from "@/lib/auth";

type Team = NonNullable<Awaited<ReturnType<typeof api.api.team.get>>["data"]>;
const panel = "min-w-0 rounded-lg border border-[var(--color-rule)] bg-[var(--color-white)] p-5 sm:p-6";
const primary = "inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-md bg-[var(--color-primary)] px-4 font-semibold text-white hover:bg-[var(--color-forest)] disabled:opacity-60";
const link = "inline-flex min-h-10 items-center gap-1 font-semibold text-[var(--color-primary)] hover:underline";
const muted = "text-[var(--color-muted-on-light)]";

function CopyField({ value, label }: { value: string; label: string }) {
  const [result, setResult] = useState("");
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setResult("Disalin");
    } catch {
      setResult("Pilih teks di atas dan salin secara manual.");
    }
  }
  return (
    <div className="mt-3 min-w-0 rounded-md bg-[var(--color-sage)] p-3">
      <label className="block text-sm font-semibold">{label}
        <input readOnly value={value} onFocus={(event) => event.target.select()}
          className="mt-2 block h-10 w-full rounded border border-[var(--color-control)] bg-white px-2 font-mono font-normal" />
      </label>
      <button type="button" onClick={copy} className={link + " cursor-pointer text-sm"}>
        {result === "Disalin" ? <Check size={16} /> : <Copy size={16} />}
        <span aria-live="polite">{result || "Salin"}</span>
      </button>
    </div>
  );
}

function TeamContent() {
  const { user, demoResetVersion } = useWorkspaceAuth();
  const lead = user.role === "TECH_LEAD";
  const [team, setTeam] = useState<Team | null>(null);
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [email, setEmail] = useState("");
  const [invite, setInvite] = useState<{ id: string; email: string; url: string } | null>(null);
  const [key, setKey] = useState("");

  useEffect(() => {
    let active = true;
    void api.api.team.get({ headers: getAuthHeaders() }).then(({ data, error }) => {
      if (!active) return;
      if (!data) setError(extractApiError(error, "Tim gagal dimuat."));
      else setTeam(data);
    }).catch(() => { if (active) setError("Server tidak bisa dihubungi."); });
    const refresh = () => setRevision((n) => n + 1);
    window.addEventListener("focus", refresh);
    return () => {
      active = false;
      window.removeEventListener("focus", refresh);
    };
  }, [revision, demoResetVersion]);

  async function update(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await action();
      setRevision((n) => n + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Permintaan gagal. Coba lagi.");
    } finally {
      setBusy(false);
    }
  }

  function createInvite(address: string) {
    return update(async () => {
      const { data, error } = await api.api.team.invitations.post({ email: address.trim() }, { headers: getAuthHeaders() });
      if (!data) throw new Error(extractApiError(error, "Undangan gagal dibuat."));
      setInvite({ id: data.id, email: data.email, url: window.location.origin + "/register#invite=" + data.token });
      setEmail("");
    });
  }

  function revoke(id: string) {
    return update(async () => {
      const { error } = await api.api.team.invitations({ id }).delete(undefined, { headers: getAuthHeaders() });
      if (error) throw new Error(extractApiError(error, "Undangan gagal dibatalkan."));
      if (id === invite?.id) setInvite(null);
    });
  }

  function generateKey() {
    if (team?.project.hasWebhook && !window.confirm("Kunci lama akan langsung berhenti berfungsi. Ganti kunci webhook?")) return;
    return update(async () => {
      const { data, error } = await api.api.team.webhook.post(undefined, { headers: getAuthHeaders() });
      if (!data) throw new Error(extractApiError(error, "Kunci webhook gagal dibuat."));
      setKey(data.key);
    });
  }

  const reportUrl = (process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000").replace(/\/+$/, "") + "/api/incidents/report";
  return (
    <div className="mx-auto max-w-6xl space-y-6 wrap-anywhere">
      <header className="flex flex-wrap items-end justify-between gap-3 border-b border-[var(--color-rule)] pb-5">
        <div>
          <p className="mb-2 font-mono text-sm font-semibold text-[var(--color-primary)]">Tim &amp; Project</p>
          <h1 className="text-4xl font-bold tracking-tight">{team?.project.name ?? "Tim Anda"}</h1>
        </div>
        <Link className={link} href={"/status?projectId=" + user.projectId}>Lihat status publik <ArrowUpRight size={18} /></Link>
      </header>
      {error && <div role="alert" className="rounded-md bg-[var(--color-dusty-rose)] p-4">
        {error} <button className="cursor-pointer underline" onClick={() => { setError(""); setRevision((n) => n + 1); }}>Muat ulang</button>
      </div>}
      {!team && !error && <p role="status">Memuat anggota tim…</p>}
      {team && <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(320px,1fr)]">
        <div className="grid min-w-0 gap-6">
          {lead && <section className={panel + " border-t-4 border-t-[var(--color-primary)]!"}>
            <h2 className="text-xl font-semibold">Undang Developer</h2>
            <p className={"mt-2 " + muted}>Gunakan email yang belum terdaftar. Kirim sendiri ke penerima agar mereka bisa mengatur kata sandi. Link berlaku 48 jam dan hanya bisa dipakai sekali.</p>
            <form className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-end" onSubmit={(event) => {
              event.preventDefault();
              void createInvite(email);
            }}>
              <label className="min-w-0 flex-1 text-sm font-semibold">Email Developer
                <input type="email" required maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)}
                  placeholder="developer@example.com" className="mt-2 block h-11 w-full rounded-md border border-[var(--color-control)] bg-white px-3 text-base font-normal" />
              </label>
              <button className={primary} disabled={busy}><Link2 size={18} />Buat link</button>
            </form>
            {invite && team.pending.some((row) => row.id === invite.id) && (
              <CopyField key={invite.url} label={"Kirim hanya ke " + invite.email} value={invite.url} />
            )}
            {team.pending.length > 0 && <div className="mt-5 border-t border-[var(--color-rule)] pt-4">
              <h3 className="font-semibold">Menunggu konfirmasi</h3>
              <p className={"mt-1 text-sm " + muted}>Membuat ulang link akan menonaktifkan link sebelumnya.</p>
              {team.pending.map((row) => (
                <div key={row.id} className="mt-3 flex flex-wrap items-center justify-between gap-x-4">
                  <div>{row.email}<p className={"text-sm " + muted}>Berlaku sampai {new Date(row.expiresAt).toLocaleString("id-ID")}</p></div>
                  <div className="flex gap-4 text-sm">
                    <button disabled={busy} className={link + " cursor-pointer"} onClick={() => createInvite(row.email)}>Buat ulang</button>
                    <button disabled={busy} className="cursor-pointer text-[var(--color-error-text)] hover:underline" onClick={() => revoke(row.id)}>Batalkan</button>
                  </div>
                </div>
              ))}
            </div>}
          </section>}
          <section className={panel}>
            <h2 className="flex items-center gap-2 text-xl font-semibold"><Users size={20} /> Anggota tim ({team.members.length})</h2>
            <ul className="mt-3 divide-y divide-[var(--color-rule)]">
              {team.members.map((member) => (
                <li key={member.id} className="flex flex-wrap items-center justify-between gap-2 py-4 last:pb-0">
                  <div><strong>{member.name}</strong>{member.id === user.id && " (Anda)"}<p className={muted}>{member.email}</p></div>
                  <span className="rounded bg-[var(--color-sage)] px-2 py-1 text-sm font-medium">{roleLabel(member.role)}</span>
                </li>
              ))}
            </ul>
          </section>
        </div>
        <aside className={panel}>
          <h2 className="flex items-center gap-2 text-xl font-semibold"><Webhook size={20} /> Hubungkan aplikasi</h2>
          {lead ? <>
            <p className={"mt-3 " + muted}>Tambahkan layanan, lalu gunakan slug layanan sebagai <code>serviceSlug</code> saat mengirim laporan dari server aplikasi.</p>
            <Link href="/services" className={link}>Kelola layanan <ArrowUpRight size={16} /></Link>
            <div className="my-4 rounded-md bg-[var(--color-paper)] p-3 font-mono text-sm">POST {reportUrl}</div>
            <p className={muted}>Kirim kunci lewat header <code>x-webhook-key</code>. Simpan di server aplikasi. Kunci hanya tampil sekali.</p>
            {key && <CopyField key={key} value={key} label="Kunci webhook" />}
            <button onClick={generateKey} className={link + " mt-2 cursor-pointer"} disabled={busy}>
              {team.project.hasWebhook ? "Ganti kunci webhook" : "Buat kunci webhook"}
            </button>
            {!user.hasManagedIntegrations && <p className={"mt-4 border-t border-[var(--color-rule)] pt-4 text-sm " + muted}>GitHub, email pelanggan, dan verifikasi pemulihan otomatis belum tersedia untuk project baru.</p>}
          </> : <p className={"mt-2 " + muted}>Hubungi Tech Lead untuk menambahkan layanan atau meminta akses webhook.</p>}
        </aside>
      </div>}
    </div>
  );
}

export default function TeamPage() {
  return <WorkspaceShell><TeamContent /></WorkspaceShell>;
}
