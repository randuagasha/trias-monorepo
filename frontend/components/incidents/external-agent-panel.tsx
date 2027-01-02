import { useState } from "react";
import { Check, Copy, Download, FileUp, Terminal } from "lucide-react";
import { api } from "@/lib/api-client";
import { extractApiError, getAuthHeaders } from "@/lib/auth";
import type { AgentStepItem, IncidentDetail } from "./types";

type Action = "download" | "import" | "cancel";
const maxSize = 256 * 1024;

export function ExternalAgentPanel({ incident, task, onReload }: {
  incident: IncidentDetail;
  task: AgentStepItem;
  onReload: () => void;
}) {
  const [busy, setBusy] = useState<Action | null>(null);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [downloaded, setDownloaded] = useState(false);
  const [result, setResult] = useState("");
  const [filename, setFilename] = useState("");
  const [paste, setPaste] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const name = "investigation-" + incident.code + ".md";
  const prompt = "Baca " + name + ". Ikuti format tugas dan buat hanya agent-result.json. Jangan ubah kode, commit, atau push.";
  const endpoint = api.api.incidents({ id: incident.id }).external({ taskId: task.id });

  async function run(action: Action) {
    if (busy) return;
    setBusy(action);
    setError("");
    try {
      const headers = getAuthHeaders();
      if (action === "download") {
        const response = await endpoint.get({ headers });
        if (response.error) {
          setError(extractApiError(response.error, "Tugas gagal diunduh."));
          return;
        }
        const url = URL.createObjectURL(new Blob([response.data.markdown], { type: "text/markdown;charset=utf-8" }));
        const link = document.createElement("a");
        link.href = url;
        link.download = name;
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        setDownloaded(true);
        return;
      }
      if (action === "import" && new Blob([result]).size > maxSize) {
        setError("Ukuran maksimum 256 KiB.");
        return;
      }
      const response = action === "cancel"
        ? await endpoint.cancel.post(undefined, { headers })
        : await endpoint.import.post({ result }, { headers });
      if (response.error) {
        setError(extractApiError(response.error, "Tugas belum diproses. Coba lagi."));
        return;
      }
      onReload();
    } catch {
      setError("Tidak dapat menghubungi TRIASE. Muat ulang untuk memeriksa status tugas.");
    } finally {
      setBusy(null);
    }
  }

  async function selectFile(file?: File) {
    if (!file) return;
    setResult("");
    setFilename("");
    if (file.size === 0 || file.size > maxSize || !/\.json$/i.test(file.name)) {
      setError("Pilih file JSON yang tidak kosong, maksimum 256 KiB.");
      return;
    }
    try {
      setResult(await file.text());
      setFilename(file.name);
      setError("");
    } catch {
      setError("File tidak dapat dibaca. Coba tempel JSON.");
    }
  }

  return (
    <section aria-label="Agen eksternal" className="min-w-0 border border-[var(--rule-strong)] bg-[var(--sheet)] text-sm leading-relaxed [overflow-wrap:anywhere]">
      <header className="flex flex-wrap items-center justify-between gap-2 bg-[var(--blue-sheet)] px-4 py-3">
        <h3 className="flex items-center gap-2 font-semibold"><Terminal size={16} /> Agen eksternal</h3>
        <span className="case-label">Menunggu hasil · {incident.code}</span>
      </header>
      <ol className="list-none divide-y divide-[var(--rule)] px-4">
        <li className="grid gap-2 py-4">
          <strong>1. Unduh tugas investigasi</strong>
          <p>{task.inputArgs.sourceSha
            ? "Target perbaikan: " + incident.githubEvidence?.matchedFile
            : "Kode sumber tidak tersedia. Tugas ini hanya menghasilkan diagnosis."}</p>
          <p className="text-xs text-[var(--muted)]">Periksa log dan kode sebelum membagikannya. Gunakan folder kosong untuk tugas ini.</p>
          <button type="button" className="case-button justify-self-start" disabled={!!busy} onClick={() => run("download")}>
            {downloaded ? <Check size={15} /> : <Download size={15} />}
            {busy === "download" ? "Mengunduh…" : downloaded ? "Unduh ulang tugas" : "Unduh tugas (.md)"}
          </button>
        </li>
        <li className="grid gap-2 py-4">
          <strong>2. Buka Command Code di folder tugas</strong>
          {typeof task.inputArgs.commandCodeModel === "string" && (
            <p>
              Jalankan <code>/model {task.inputArgs.commandCodeModel}</code>.
              {typeof task.inputArgs.requestedEffort === "string" && (
                <> Buka <code>/effort</code> dan pilih <code>{task.inputArgs.requestedEffort}</code> bila tersedia.</>
              )}
            </p>
          )}
          <p>Tempel instruksi berikut setelah model dan reasoning dipilih.</p>
          <code className="min-w-0 bg-[var(--paper)] p-3 text-xs select-all">{prompt}</code>
          <button type="button" className="case-button justify-self-start" onClick={async () => {
            try {
              await navigator.clipboard.writeText(prompt);
              setCopied(true);
            } catch {
              setError("Pilih teks instruksi di atas dan salin secara manual.");
            }
          }}>
            {copied ? <Check size={15} /> : <Copy size={15} />}
            {copied ? "Instruksi tersalin" : "Salin instruksi"}
          </button>
        </li>
        <li className="grid gap-3 py-4">
          <strong>3. Impor hasil untuk ditinjau</strong>
          <div className="flex flex-wrap items-center gap-3">
            {!paste && (
              <label className="case-button relative focus-within:outline-2 focus-within:-outline-offset-2 focus-within:outline-[var(--color-primary)]">
                <FileUp size={15} /> {filename ? "Ganti file" : "Pilih agent-result.json"}
                <input type="file" accept=".json,application/json" disabled={!!busy}
                  className="absolute inset-0 w-full cursor-pointer opacity-0"
                  onChange={(event) => {
                    void selectFile(event.target.files?.[0]);
                    event.target.value = "";
                  }} />
              </label>
            )}
            <button type="button" className="cursor-pointer underline" disabled={!!busy} onClick={() => {
              setPaste(!paste);
              setFilename("");
              setResult("");
              setError("");
            }}>{paste ? "Pilih file JSON" : "Tempel JSON"}</button>
          </div>
          {filename && <span role="status" className="case-label">{filename}</span>}
          {paste && (
            <textarea aria-label="Hasil JSON" placeholder="Tempel isi agent-result.json" spellCheck={false}
              className="min-h-32 w-full min-w-0 border border-[var(--rule)] bg-white p-2 font-mono text-xs"
              value={result} disabled={!!busy} onChange={(e) => setResult(e.target.value)} />
          )}
          <p className="text-xs text-[var(--muted)]">Maksimum 256 KiB. Perubahan di GitHub memerlukan persetujuan Tech Lead.</p>
          {error && <p role="alert" className="bg-[var(--clay-sheet)] p-3">{error}</p>}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button type="button" className="case-button case-button-primary" disabled={!!busy || !result.trim()} onClick={() => run("import")}>
              {busy === "import" ? "Memeriksa…" : "Validasi dan impor"}
            </button>
            <button type="button" className="cursor-pointer underline" disabled={!!busy} onClick={() => setConfirmCancel(!confirmCancel)}>
              {confirmCancel ? "Lanjutkan tugas" : "Batalkan tugas"}
            </button>
          </div>
          {confirmCancel && (
            <div className="grid gap-2 bg-[var(--clay-sheet)] p-3">
              Hasil untuk tugas ini tidak bisa diimpor lagi. Insiden dapat diinvestigasi ulang.
              <button type="button" className="case-button justify-self-start" disabled={!!busy} onClick={() => run("cancel")}>Ya, batalkan tugas</button>
            </div>
          )}
        </li>
      </ol>
    </section>
  );
}
