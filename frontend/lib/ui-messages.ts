import { localizeDraft } from "../../backend/src/agent/draft-copy";
import type { recoveryReadiness } from "../../backend/src/lib/recovery-readiness";

export const readinessLabels: Record<ReturnType<typeof recoveryReadiness>, string> = {
  "Not Verified": "Belum diperiksa",
  "Health Check Failed": "Pemeriksaan layanan gagal",
  "Pricing Check Failed": "Perhitungan harga salah",
  "Pricing Unverified": "Harga belum diverifikasi",
  "PR Unverified": "Status PR belum terverifikasi",
  "Closed Without Merge": "PR ditutup tanpa merge",
  "CI Unverified": "Hasil CI belum terverifikasi",
  "Testing in Progress": "Tes sedang berjalan",
  "CI Not Passed": "Tes CI belum lulus",
  "Waiting for Merge": "Menunggu merge PR",
  "Ready to Resolve": "Siap ditutup",
};

const messages = new Map<string, string>([
  ["Invalid approval ID.", "ID persetujuan tidak valid."],
  ["Too many requests. Please try again later.", "Terlalu banyak permintaan. Coba lagi nanti."],
  ["No matching Checkout Pricing PR found.", "PR untuk Checkout Pricing tidak ditemukan."],
  ["Check GitHub permissions for Pull requests and Actions (read).", "Periksa izin baca Pull requests dan Actions di GitHub."],
  ["Could not refresh GitHub Actions. Please retry.", "Hasil GitHub Actions gagal dimuat. Coba lagi."],
  ["Invalid incident ID.", "ID insiden tidak valid."],
  ["Incident not found.", "Insiden tidak ditemukan."],
  ["Recovery checks require a mitigated incident.", "Kurangi dampak insiden sebelum memeriksa pemulihan."],
  ["Incident status changed during the recovery check.", "Status insiden berubah saat pemulihan diperiksa."],
  ["Only mitigated incidents can be resolved.", "Kurangi dampak insiden sebelum menutupnya."],
  ["Run a new recovery check to verify the latest evidence.", "Periksa kembali pemulihan untuk memastikan bukti terbaru."],
  ["Enter a reason for manual resolution.", "Masukkan alasan penutupan manual."],
  ["Health check could not start.", "Pemeriksaan layanan tidak dapat dimulai."],
  ["Invalid SANDBOX_BASE_URL configuration.", "Konfigurasi SANDBOX_BASE_URL tidak valid."],
  ["Pricing endpoint unavailable.", "Layanan pemeriksaan harga tidak tersedia."],
  ["Unexpected pricing check response.", "Format hasil pemeriksaan harga tidak sesuai."],
  ["Could not read the pricing check. Retry verification.", "Hasil pemeriksaan harga tidak terbaca. Coba lagi."],
  ["Mengurai stack trace dan sinyal awal insiden...", "Membaca stack trace dan gejala awal…"],
  ["Memeriksa kritikalitas layanan di Service Impact Registry...", "Memeriksa prioritas layanan yang terdampak…"],
  ["Mencari pola insiden historis di basis pengetahuan runbook...", "Mencari insiden serupa di runbook…"],
  ["Mengambil diff commit terbaru dari repositori sandbox GitHub...", "Mengambil perubahan kode terbaru dari GitHub…"],
  ["Menyintesis akar masalah dan menyusun draf aksi HITL...", "Merangkum penyebab dan menyiapkan usulan tindakan…"],
  ["Calculation failed", "Perhitungan gagal"],
]);

for (const [state, label] of Object.entries(readinessLabels)) {
  messages.set(
    state + ". Confirm manual resolution and provide a reason to continue.",
    label + ". Konfirmasi penutupan manual dan masukkan alasannya.",
  );
}

// Only translate known system messages. Keep custom errors and original evidence intact.
export function systemMessage(message: string): string {
  return messages.get(message) ?? message;
}

export function recoveryMessage(message: string): string {
  return systemMessage(message)
    .replace(/^(\d+\/\d+) health requests passed\.$/, "$1 pemeriksaan berhasil.")
    .replace(/Sample (\d+): target did not respond\./g, "Layanan tidak merespons pada percobaan ke-$1.")
    .replace(/Sample (\d+): timed out\./g, "Waktu tunggu habis pada percobaan ke-$1.")
    .replace(/Sample (\d+): HTTP (\d+)\./g, "Percobaan ke-$1 mendapat respons HTTP $2.")
    .replace(/^PR #(\d+) was closed without being merged\.$/, "PR #$1 ditutup tanpa merge.")
    .replace(/^PR #(\d+) is a draft and has not been merged into the base branch\.$/, "Draft PR #$1 belum digabungkan ke branch tujuan.")
    .replace(/^PR #(\d+) has not been merged into the base branch\.$/, "PR #$1 belum digabungkan ke branch tujuan.");
}

export function statusMessage(message: string): string {
  if (!message.startsWith("Insiden ditutup oleh tim engineering.")) return message;
  return message
    .replace("Insiden ditutup oleh tim engineering.", "Tim teknis telah menutup insiden.")
    .replace("Pemeriksaan endpoint kesehatan telah lulus.", "Layanan merespons dengan normal saat diperiksa.")
    .replace("Penutupan dilakukan dengan konfirmasi manual Tech Lead; verifikasi pemulihan belum lengkap.",
      "Tech Lead mengonfirmasi penutupan secara manual. Pemeriksaan pemulihan belum lengkap.")
    .replace("Tidak ada insiden aktif lain; registri layanan ditandai OPERATIONAL.",
      "Tidak ada insiden aktif lain. Tim mencatat layanan sebagai normal.")
    .replace(/Layanan masih memiliki (\d+) insiden aktif; status kesehatan tetap DEGRADED\./,
      "Layanan masih terganggu karena ada $1 insiden aktif.")
    .replace(/Layanan masih memiliki (\d+) insiden aktif; status kesehatan tetap OUTAGE\./,
      "Layanan masih terhenti karena ada $1 insiden aktif.");
}

export function reportNarrative(text: string) {
  return localizeDraft(text).replace(/\b[Kk]ritikalitas (P\d)\b/g, "prioritas $1");
}

export function recoveryEvidence(message: string): string {
  return message
    .replace(/^Tidak ada PR terkait pada approval terakhir\.$/gm, "Tidak ada PR yang terkait dengan persetujuan terakhir.")
    .replace(/^Alasan override:/gm, "Alasan penutupan manual:")
    .replace(/^Belum ada recovery check yang tersimpan\.$/gm, "Belum ada hasil pemeriksaan pemulihan.");
}

export function investigationMessage(message: string): string {
  if (message === "Tidak ditemukan runbook historis yang cocok secara langsung.") return "Belum ada runbook yang cocok dengan gejala ini.";
  if (/^Langkah dilewati karena GitHub belum terhubung ke (?:project|proyek) ini\.$/.test(message)) return "GitHub belum tersedia untuk proyek ini.";
  if (message.startsWith("Layanan terdampak: ")) {
    return message
      .replace(/\((P\d), status /, "(prioritas $1, status ")
      .replace("status OPERATIONAL)", "status normal)")
      .replace("status DEGRADED)", "status terganggu)")
      .replace("status OUTAGE)", "status terhenti)");
  }
  if (!message.startsWith("Diagnosis selesai (")) return systemMessage(message);
  return message
    .replace(", confidence ", ", tingkat keyakinan ")
    .replace(" — Auto-escalated (SLA_BREACH)", ". Insiden otomatis diteruskan karena SLA terlewat")
    .replace(" — Auto-escalated (AI_LOW_CONFIDENCE)", ". Insiden otomatis diteruskan karena AI belum yakin")
    .replace(" — Auto-escalated (TOOL_FAILURE)", ". Insiden otomatis diteruskan karena pemeriksaan gagal")
    .replace("Menunggu persetujuan TECH_LEAD.", "Usulan dikirim ke Tech Lead untuk ditinjau.")
    .replace("Snapshot file sumber tidak tersedia.", "TRIASE belum bisa membaca isi file sumber.");
}
