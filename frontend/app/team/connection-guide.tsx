"use client";

import Link from "next/link";
import { type ComponentProps, useEffect, useState } from "react";
import { ArrowRight, Check, ChevronDown, Copy, Eye, EyeOff, RefreshCw, Webhook } from "lucide-react";
import { api, API_BASE_URL } from "@/lib/api-client";
import { extractApiError, getAuthHeaders } from "@/lib/auth";
import { formats, integrationSamples, type Format } from "./integration-samples";

type Service = NonNullable<Awaited<ReturnType<typeof api.api.services.get>>["data"]>["items"][number];
const webhook = api.api.team.webhook;
type Status = NonNullable<Awaited<ReturnType<ReturnType<typeof webhook>["get"]>>["data"]>;
const primary = "inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-md bg-[var(--color-primary)] px-4 font-semibold text-white hover:bg-[var(--color-forest)] disabled:cursor-not-allowed disabled:opacity-60";
const textButton = "inline-flex min-h-10 cursor-pointer items-center gap-2 font-semibold text-[var(--color-primary)] hover:underline disabled:opacity-60";
const input = "mt-1 block min-h-11 w-full min-w-0 rounded-md border bg-white px-3 font-normal";
const hint = "text-[var(--color-muted-on-light)]";
const steps = ["Pilih layanan", "Buat kunci webhook", "Pasang webhook", "Cek pengiriman"];

function GuideSelect(props: ComponentProps<"select">) {
  return (
    <span className="relative mt-1 block min-w-0">
      <select {...props} className="block min-h-11 w-full min-w-0 appearance-none truncate rounded-md border bg-white pr-10 pl-3 font-normal forced-colors:appearance-auto" />
      <ChevronDown aria-hidden="true" size={18} className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 forced-colors:hidden" />
    </span>
  );
}

function CopyBlock({ label, value, secret = false }: { label: string; value: string; secret?: boolean }) {
  const [message, setMessage] = useState("");
  const [hidden, setHidden] = useState(secret);
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setMessage("Disalin");
    } catch {
      setHidden(false);
      setMessage("Salin manual");
    }
  }
  return <div className="min-w-0 rounded-md border bg-[var(--color-paper)] px-3 pb-3">
    <div className="flex flex-wrap items-center justify-between gap-x-2 text-sm">
      <strong>{label}</strong>
      <div className="flex gap-3">
        {secret && <button className={textButton} onClick={() => setHidden(!hidden)}
          aria-label={hidden ? "Lihat kunci" : "Sembunyikan kunci"}>{hidden ? <Eye size={18}/> : <EyeOff size={18}/>}</button>}
        <button className={textButton} aria-label={"Salin " + label} onClick={copy}>
          {message === "Disalin" ? <Check size={16}/> : <Copy size={16}/>}<span aria-live="polite">{message || "Salin"}</span>
        </button>
      </div>
    </div>
    <pre tabIndex={0} className="max-h-72 overflow-auto whitespace-pre-wrap font-mono text-sm leading-6 wrap-anywhere">{hidden ? "••••••••••••••••" : value}</pre>
  </div>;
}

function SetupInstructions({ slug }: { slug: string }) {
  const [format, setFormat] = useState<Format>(formats[0]);
  const sample = integrationSamples(API_BASE_URL, slug);
  return <>
    <label className="block font-semibold">Pilih cara mengirim laporan
      <GuideSelect value={format} onChange={(e) => setFormat(e.target.value as Format)}>
        {formats.map((item) => <option key={item} value={item}>{item === "Lereng Kopi" ? "Lereng Kopi (contoh)" : item}</option>)}
      </GuideSelect>
    </label>
    {format === "Aplikasi sudah mendukung webhook" ? <>
      <p>Di pengaturan aplikasi, pilih pemicu saat terjadi error. Gunakan metode <strong>POST</strong> ke alamat ini.</p>
      <CopyBlock label="URL webhook" value={sample.endpoint}/>
      <p>Tambahkan header <code>Content-Type: application/json</code> dan <code>x-webhook-key</code> berisi kunci proyek di kolom rahasia.</p>
      <CopyBlock label="JSON untuk uji koneksi" value={sample.test}/>
      <p>Setelah uji berhasil, <strong>hapus testOnly</strong>. Isi <code>title</code> dan <code>description</code> dari data error. Biarkan <code>serviceSlug</code> tetap sama.</p>
      <p className={hint}>Jika aplikasi tidak bisa mengatur header dan isi JSON, pilih contoh kode server di atas.</p>
    </> : <>
      <p>Simpan dua variabel ini di server aplikasi Anda. Ganti <code>&lt;kunci-project&gt;</code> dengan kunci dari langkah 2. Mulai ulang server atau deploy ulang setelah menyimpan.</p>
      <CopyBlock label="Variabel server" value={sample.env}/>
      {format === "Lereng Kopi" ?
        <p>{slug === "checkout-api" ? "Pelapor checkout sudah terpasang. Saat checkout gagal, toko akan mengirim laporan ke TRIASE." : "Untuk laporan checkout, buat atau pilih layanan dengan slug checkout-api di langkah 1."}</p>
        : <>
          <p>Panggil fungsi ini di server saat terjadi error. Gunakan satu <code>eventId</code> unik per kejadian dan pakai kembali ID yang sama bila mengulang pengiriman.</p>
          <CopyBlock label={format} value={format === "Python" ? sample.python : sample.node}/>
        </>}
    </>}
    <p className={hint}>Jangan menaruh kunci di JavaScript browser. Hindari mengirim kata sandi, token, atau data pelanggan dalam laporan.</p>
  </>;
}

function Delivery({ status, slug, refresh, busy }: {
  status: Status; slug: string; refresh: () => void; busy: boolean;
}) {
  const [shell, setShell] = useState("PowerShell");
  const samples = integrationSamples(API_BASE_URL, slug);
  return <>
    <div className="space-y-2 rounded-md bg-[var(--color-sage)] p-4" role="status">
      <strong>{status.report ? "Laporan webhook diterima" : "Menunggu laporan pertama"}</strong>
      {status.report && <p><Link className="font-semibold underline" href={"/incidents/" + status.report.id}>Buka {status.report.code}</Link> · {new Date(status.report.at).toLocaleString("id-ID")}</p>}
      <p>{status.testedAt ? "Uji dari TRIASE berhasil pada " + new Date(status.testedAt).toLocaleString("id-ID") : "Koneksi belum diuji dari TRIASE."}</p>
      {status.externalTestedAt && <p>Uji dari aplikasi diterima pada {new Date(status.externalTestedAt).toLocaleString("id-ID")}</p>}
      <button className={textButton} onClick={refresh} disabled={busy}><RefreshCw size={16}/>Perbarui riwayat pengiriman</button>
    </div>
    <p>Jalankan perintah ini di server setelah mengatur TRIASE_API_URL dan TRIASE_WEBHOOK_KEY. Pengujian hanya tercatat di log audit. Laporan tanpa <code>testOnly</code> akan muncul di daftar insiden.</p>
    <label className="block font-semibold">Terminal
      <GuideSelect value={shell} onChange={(e) => setShell(e.target.value)}>
        <option>PowerShell</option><option>Bash / zsh</option>
      </GuideSelect>
    </label>
    <CopyBlock key={shell} label="Perintah uji" value={shell === "PowerShell" ? samples.powershell : samples.command}/>
    <details>
      <summary className="cursor-pointer font-semibold">Laporan belum masuk?</summary>
      <ul className="mt-2 list-disc space-y-1 pl-5">
        <li>401 — Periksa kunci proyek dan header x-webhook-key di server.</li>
        <li>422 — Periksa slug, judul (3–200 karakter), dan deskripsi (5–4.000 karakter).</li>
        <li>409 — Gunakan eventId baru untuk kejadian yang berbeda.</li>
        <li>429 — Tunggu satu menit sebelum mengirim ulang.</li>
        <li>Uji berhasil, tetapi tidak ada insiden — hapus testOnly dan pastikan aplikasi mengirim laporan ketika terjadi error.</li>
      </ul>
    </details>
  </>;
}

function AddService({ onCreated, disabled }: { onCreated: (service: Service) => void; disabled: boolean }) {
  const [name, setName] = useState("");
  const [customSlug, setCustomSlug] = useState<string>();
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const slug = customSlug ?? name.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 64);
  return <form className="space-y-4" onSubmit={async (event) => {
    event.preventDefault();
    if (saving) return;
    const form = new FormData(event.currentTarget);
    setSaving(true);
    setError("");
    try {
      const { data, error } = await api.api.services.post({
        name: name.trim(), slug, endpointPath: String(form.get("path")).trim() || "/",
        criticality: form.get("priority") as Service["criticality"], description: name.trim(),
      }, { headers: getAuthHeaders() });
      if (!data) setError(extractApiError(error, "Layanan belum tersimpan."));
      else onCreated(data.item);
    } catch {
      setError("Server tidak bisa dihubungi. Coba lagi.");
    } finally {
      setSaving(false);
    }
  }}>
    <p className={hint}>Daftarkan bagian aplikasi yang ingin dipantau. Nama, slug, dan jalur layanan terlihat di halaman status publik.</p>
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="min-w-0 font-semibold">Nama layanan<input className={input} required minLength={2} maxLength={100} value={name} onChange={(e) => setName(e.target.value)} placeholder="Checkout API"/></label>
      <label className="min-w-0 font-semibold">Slug layanan<input className={input} required minLength={2} maxLength={64} pattern="[a-z0-9][a-z0-9\-]*" title="Gunakan huruf kecil, angka, atau tanda hubung" value={slug} onChange={(e) => setCustomSlug(e.target.value.toLowerCase())} placeholder="checkout-api"/></label>
      <label className="min-w-0 font-semibold">Jalur layanan<input name="path" className={input} maxLength={160} placeholder="/api/checkout" pattern="/[^?# ]*" title="Awali dengan / tanpa parameter"/></label>
      <label className="min-w-0 font-semibold">
        Prioritas
        <GuideSelect name="priority" defaultValue="P2">
          <option value="P0">P0 · Kritis</option>
          <option value="P1">P1 · Tinggi</option>
          <option value="P2">P2 · Sedang</option>
          <option value="P3">P3 · Rendah</option>
        </GuideSelect>
      </label>
    </div>
    {error && <p role="alert">{error}</p>}
    <button className={primary} disabled={disabled || saving || name.trim().length < 2}>Simpan layanan <ArrowRight size={17}/></button>
  </form>;
}

interface GuideProps {
  lead: boolean;
  managed: boolean;
  hasWebhook: boolean;
  onChange: () => void;
}

export function ConnectionGuide({ lead, managed, hasWebhook, onChange }: GuideProps) {
  const [items, setItems] = useState<Service[] | null>(null);
  const [serviceId, setServiceId] = useState("");
  const [adding, setAdding] = useState(false);
  const [step, setStep] = useState<number | null>(null);
  const [key, setKey] = useState("");
  const [existing, setExisting] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const [state, setState] = useState<Status | null>(null);
  const [revision, setRevision] = useState(0);
  const selected = items?.find(item => item.id === serviceId) ?? items?.[0];
  const id = selected?.id;
  const active = state?.hasKey ?? hasWebhook;
  const nextSetupStep = active ? 2 : 1;
  const defaultStep = selected && lead ? nextSetupStep : 0;
  const current = step ?? (state?.report || state?.testedAt || state?.externalTestedAt ? 3 : defaultStep);

  useEffect(() => {
    let live = true;
    void api.api.services.get({ headers: getAuthHeaders() }).then(({ data, error }) => {
      if (!live) return;
      if (!data) setError(extractApiError(error, "Layanan gagal dimuat."));
      else setItems(data.items);
    }).catch(() => { if (live) setError("Gagal memuat layanan. Periksa koneksi."); });
    return () => { live = false; };
  }, [retry]);

  useEffect(() => {
    if (!id) return;
    let live = true;
    async function refresh(serviceId: string) {
      try {
        const response = await webhook({ serviceId }).get({ headers: getAuthHeaders() });
        if (!live) return;
        if (!response.data) setError(extractApiError(response.error, "Status belum bisa dimuat."));
        else setState(response.data);
      } catch {
        if (live) setError("Status belum bisa dimuat. Periksa koneksi.");
      }
    }
    void refresh(id);
    const focus = () => void refresh(id);
    window.addEventListener("focus", focus);
    return () => { live = false; window.removeEventListener("focus", focus); };
  }, [id, revision, hasWebhook]);

  function select(id: string) {
    setError("");
    setServiceId(id);
    setState(null);
    setStep(null);
    setAdding(false);
  }

  function refresh() {
    setError("");
    setRevision(n => n + 1);
    if (!items) setRetry(n => n + 1);
  }

  async function changeKey(revoke: boolean) {
    if (busy) return;
    if (active && !window.confirm((revoke ? "Cabut kunci proyek?" : "Ganti kunci proyek?") +
      " Semua layanan yang memakai kunci ini akan langsung berhenti mengirim laporan sampai kuncinya diperbarui.")) return;
    setBusy(true);
    setError("");
    try {
      const headers = getAuthHeaders();
      if (revoke) {
        const result = await webhook.delete(undefined, { headers });
        if (!result.data) throw new Error(extractApiError(result.error, "Kunci gagal dicabut."));
        setKey("");
      } else {
        const result = await webhook.post(undefined, { headers });
        if (!result.data) throw new Error(extractApiError(result.error, "Kunci gagal dibuat."));
        setKey(result.data.key);
      }
      setState({ hasKey: !revoke, testedAt: null, externalTestedAt: null, report: null });
      setExisting("");
      refresh();
      onChange();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Periksa koneksi dan coba lagi.");
    } finally {
      setBusy(false);
    }
  }

  async function testKey() {
    if (busy || !selected) return;
    setError("");
    setBusy(true);
    try {
      const result = await api.api.incidents.report.post({
        serviceSlug: selected.slug, testOnly: true, title: "Uji koneksi", description: "Pemeriksaan dari dashboard TRIASE",
      }, { headers: { "x-webhook-key": key || existing.trim(), ...getAuthHeaders() } });
      if (!result.data || !("testOnly" in result.data)) {
        setError(extractApiError(result.error, "Uji gagal. Periksa kunci dan layanan."));
        return;
      }
      setExisting("");
      setStep(3);
      refresh();
    } catch {
      setError("Uji gagal. Periksa koneksi ke server.");
    } finally {
      setBusy(false);
    }
  }

  const done = [!!selected, active, !!state?.externalTestedAt || !!state?.report, !!state?.report];
  return <section id="webhook" className="min-w-0 scroll-mt-6 overflow-hidden rounded-lg border bg-[var(--color-white)]">
    <div className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-4 sm:px-6">
      <h2 className="flex items-center gap-2 text-xl font-semibold"><Webhook size={22}/> Hubungkan aplikasi</h2>
      {selected && <span className="rounded-md bg-[var(--color-sage)] px-3 py-1 font-mono text-sm">{selected.slug}</span>}
    </div>
    <div className="grid min-w-0 md:grid-cols-[14rem_minmax(0,1fr)]">
      <nav aria-label="Langkah menghubungkan aplikasi" className="grid content-start gap-1 bg-[var(--color-paper)] p-3 sm:grid-cols-2 md:grid-cols-1">
        {steps.map((label, index) => (
          <button key={label} disabled={busy || !items || (index > 0 && !selected) || (index === 1 && !lead)}
            aria-current={current === index ? "step" : undefined}
            onClick={() => { setStep(index); setError(""); setAdding(false); setExisting(""); }}
            className="flex min-h-11 cursor-pointer items-center gap-3 rounded-md px-3 text-left font-medium aria-[current=step]:bg-[var(--color-sage-active)] aria-[current=step]:text-[var(--color-forest)] hover:bg-[var(--color-sage)] disabled:cursor-default disabled:opacity-60">
            <span className="grid size-6 shrink-0 place-items-center rounded-full border border-current font-mono text-sm">
              {done[index] ? <Check size={15} aria-label="Selesai"/> : index + 1}
            </span>{index === 1 && active ? "Kunci webhook aktif" : label}
          </button>
        ))}
        <Link href="/services" className={textButton + " ml-3 mt-2 text-sm"}>Kelola layanan <ArrowRight size={16}/></Link>
      </nav>
      <div className="min-w-0 space-y-4 p-4 sm:p-6">
        {error && <div role="alert" className="rounded-md bg-[var(--color-dusty-rose)] p-3">{error} <button onClick={refresh} className="cursor-pointer underline">Muat ulang</button></div>}
        {!items && !error && <p role="status">Memuat layanan…</p>}
        {items && current === 0 && <>
          {selected && <>
            <label className="block font-semibold">Layanan yang akan mengirim laporan
              <GuideSelect value={selected.id} onChange={e => select(e.target.value)}>
                {items.map(item => <option key={item.id} value={item.id}>{item.name} · {item.slug}</option>)}
              </GuideSelect>
            </label>
            <div className="flex flex-wrap gap-4">
              <button className={primary} onClick={() => setStep(lead ? 1 : 2)}>Lanjut <ArrowRight size={16}/></button>
              {lead && <button className={textButton} onClick={() => setAdding(!adding)}>{adding ? "Batal" : "Tambah layanan"}</button>}
            </div>
          </>}
          {lead && (!selected || adding) && <AddService disabled={busy} onCreated={service => {
            setItems([...items, service]); select(service.id); setStep(1);
          }}/>}
          {!lead && <p>Minta Tech Lead menyiapkan layanan dan menyimpan kunci di server aplikasi. Anda bisa melihat panduan dan mengecek laporan setelah layanan dibuat.</p>}
        </>}
        {current === 1 && lead && <>
          <h3 className="text-lg font-semibold">{active ? "Kunci proyek sudah aktif" : "Buat kunci untuk server aplikasi"}</h3>
          <p className={hint}>Semua layanan di proyek ini memakai satu kunci. Simpan di pengaturan rahasia server. Kunci hanya ditampilkan saat dibuat.</p>
          {key && <CopyBlock key={key} label="Kunci webhook" value={key} secret/>}
          {active && !key && <p>Jika sudah disimpan, langsung lanjut ke pemasangan. Ganti kunci hanya jika hilang atau bocor.</p>}
          <div className="flex flex-wrap gap-x-5 gap-y-2">
            {active && <button className={primary} disabled={busy} onClick={() => setStep(2)}>Pasang webhook <ArrowRight size={16}/></button>}
            <button className={active ? textButton : primary} disabled={busy} onClick={() => changeKey(false)}>{active ? "Ganti kunci" : "Buat kunci webhook"}</button>
            {active && <button className="cursor-pointer font-semibold text-[var(--color-error-text)] hover:underline" disabled={busy} onClick={() => changeKey(true)}>Cabut kunci</button>}
          </div>
          {managed && <p className={hint}>Kunci lama di konfigurasi server dikelola terpisah. Mengganti atau mencabut kunci proyek tidak menonaktifkan kunci server tersebut.</p>}
        </>}
        {current === 2 && selected && <>
          <SetupInstructions key={selected.id} slug={selected.slug}/>
          <button className={primary} onClick={() => setStep(3)}>Cek pengiriman <ArrowRight size={16}/></button>
        </>}
        {current === 3 && selected && <>
          {!state && !error && <p role="status">Memeriksa pengiriman…</p>}
          {state && !active && <p>Belum ada kunci proyek. {lead ? <button className={textButton} onClick={() => setStep(1)}>Buat kunci webhook</button> : "Hubungi Tech Lead."}</p>}
          {state && active && <>
            {lead && <div className="space-y-3">
              <p>Uji di sini untuk memeriksa kunci dan slug. Untuk memastikan website sudah mengirim data, tunggu laporan dari aplikasi.</p>
              {!key && <label className="block font-semibold">Kunci webhook proyek
                <input type="password" autoComplete="off" className={input} maxLength={512} value={existing} onChange={e => setExisting(e.target.value)} placeholder="Tempel kunci yang tersimpan di server"/>
              </label>}
              <button className={primary} onClick={testKey} disabled={busy || !(key || existing.trim())}>{busy ? "Menguji…" : "Uji webhook"}</button>
            </div>}
            <Delivery key={selected.id} status={state} slug={selected.slug} refresh={refresh} busy={busy}/>
          </>}
        </>}
      </div>
    </div>
    {!managed && <p className={"border-t px-5 py-3 text-sm " + hint}>Webhook mengirim insiden untuk diinvestigasi. Koneksi GitHub, email pelanggan, dan cek pemulihan otomatis belum tersedia di proyek ini.</p>}
  </section>;
}
