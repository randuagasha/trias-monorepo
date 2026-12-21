# TRIASE

TRIASE membantu tim engineering menginvestigasi insiden, mengukur dampaknya, dan menyiapkan tindakan berdasarkan bukti. Agen AI mengumpulkan bukti dan menyusun draf. Tech Lead memegang keputusan untuk menerbitkan pembaruan status, membuka GitHub Issue atau Draft PR dengan regression test, dan mengirim email klien. Proyek ini dikembangkan untuk Tech League 2026, kategori Software Development.

## Arsitektur

| Komponen | Peran | Port lokal bawaan |
| --- | --- | --- |
| `frontend/` | Next.js App Router, React, dan Tailwind CSS untuk workspace operasional dan halaman publik. Memanggil API lewat Eden Treaty dan membaca streaming investigasi lewat SSE. | `3000` |
| `backend/` | ElysiaJS dengan prefix `/api`, Drizzle ORM dan PostgreSQL untuk data, serta integrasi AI, GitHub, dan Resend. | `4000` |
| `triase-sandbox-shop` | Repo Bun terpisah berisi toko sintetis yang melaporkan kegagalan ke `POST /api/incidents/report`. Riwayat Git-nya menjadi sumber diff investigasi dan repo ini menerima GitHub Issue/Draft PR yang disetujui dan menyediakan GET /health untuk recovery check. | `4100` |

Kedua workspace memakai satu lockfile Bun. Kontrak API, lifecycle insiden, dan alur penyimpanan dijelaskan di [SPEC.md](SPEC.md) dan [docs/FLOW.md](docs/FLOW.md). Kode toko sintetis ada di [triase-sandbox-shop](https://github.com/RezaAdityaRamadhan26/triase-sandbox-shop).

## Fitur utama

| Fitur | Fungsi |
| --- | --- |
| Incident Inbox (`/incidents`) | Menampilkan insiden dari webhook, laporan pelanggan, atau simulasi. Daftar dapat difilter menurut status dan severity. |
| SLA & Escalation | Menghitung tenggat menurut severity, mempertahankan breach historis menggunakan mitigatedAt/resolvedAt, serta mendukung eskalasi manual dan otomatis. |
| Live SSE 5-Step AI Investigation | Mengalirkan progres parsing stack trace, registri layanan, pencarian runbook, diff GitHub, dan sintesis diagnosis. |
| Structured Investigation Evidence | Menyimpan githubEvidence, matchedRunbooks, dan immediateMitigation; menampilkan visual diff, runbook terkait, serta mitigasi terpisah dari proposedPatch. |
| HITL Approval Gate | Menampilkan bukti bersama draf tindakan. Tech Lead dapat memilih dan mengedit draf Issue, Status, Email, dan Draft PR sebelum menyetujui atau menolak. Approval tanpa aksi ditolak. Developer dapat meninjau. |
| Coding Agent Fix Prompt Generator | Menyusun prompt perbaikan yang dapat disalin dari bukti, diagnosis, dan usulan patch. |
| Draft PR & Regression Test | Agent membaca snapshot sumber dan menyusun prDraft; createDraftPr memerlukan approval, menulis branch dan dua file via Octokit, menyimpan externalRefs. Tidak auto-merge. |
| Recovery Check & Postmortem | Tiga probe health, pembacaan status PR, Resolve dengan konfirmasi bila belum terverifikasi, perlindungan service health, postmortem terstruktur dan opsi arsip runbook. |
| Public Status (`/status`) | Menampilkan kesehatan layanan, riwayat pembaruan, dan form laporan pelanggan tanpa login. |
| Service Registry (`/services`) | Menampilkan kritikalitas dan kesehatan layanan. Tech Lead dapat menambah atau mengubah entri. |
| Runbooks (`/runbooks`) | Mencari catatan resolusi dan membuka insiden asal. |
| Audit Logs (`/audit-logs`) | Menelusuri kejadian operasional dengan filter insiden dan detail metadata. |

## Prasyarat

- Git, Bun 1.4.5, dan Node.js yang kompatibel (backend Vercel dikunci ke 22.x).
- PostgreSQL khusus pengembangan atau demo. Backend memakai koneksi tanpa TLS untuk host loopback dan mewajibkan TLS untuk host remote. Isi CA Aiven untuk mengaktifkan verifikasi sertifikat.
- Untuk demo integrasi, siapkan penyedia API yang kompatibel dengan OpenAI, fine-grained PAT khusus repo sandbox dengan Contents dan Pull requests Read and write serta Issues Read and write, serta kredensial Resend dan alamat pengirim yang telah dikonfigurasi.

## Variabel lingkungan

Semua nilai di bawah adalah contoh sintetis. Salin dari `.env.example` masing-masing workspace pada checkout baru dan isi nilai sebenarnya hanya di konfigurasi lokal. `DATABASE_URL` diperlukan untuk backend. Isi pengaturan AI, webhook, GitHub, dan Resend sesuai bagian demo yang akan dijalankan.

**`backend/.env.local`**

```dotenv
PORT=4000
DATABASE_URL=postgres://demo_user:example-password@127.0.0.1:5432/triase_demo
DATABASE_CA_CERT=""
FRONTEND_URL=http://localhost:3000
AI_BASE_URL=https://ai.example.test/v1
AI_API_KEY=replace-with-ai-key
AI_MODEL=example-primary-model
AI_FALLBACK_MODEL=example-fallback-model
AI_REQUEST_TIMEOUT_MS=45000
AI_LOW_CONFIDENCE_THRESHOLD=70
GITHUB_TOKEN=replace-with-github-token
GITHUB_SANDBOX_OWNER=example-owner
GITHUB_SANDBOX_REPO=example-sandbox-repo
SANDBOX_BASE_URL=http://localhost:4100
RESEND_API_KEY=replace-with-resend-key
RESEND_FROM_EMAIL=triase@example.test
DEFAULT_CLIENT_EMAIL=client@example.test
TECH_LEAD_ALERT_EMAIL=lead@example.test
WEBHOOK_API_KEY=replace-with-demo-webhook-key
DEMO_RESET_SECRET=replace-with-demo-reset-secret
RATE_LIMIT_MAX_PER_MIN=10
```

**`frontend/.env.local`**

```dotenv
NEXT_PUBLIC_API_URL=http://localhost:4000
```

**`triase-sandbox-shop/.env`**

```dotenv
PORT=4100
TRIASE_API_URL=http://localhost:4000
TRIASE_WEBHOOK_KEY=replace-with-demo-webhook-key
```

Sandbox memakai `TRIASE_API_URL` (base URL backend tanpa suffix /api) dan menambahkan `/api/incidents/report` di reporter. Gunakan nilai yang sama untuk `TRIASE_WEBHOOK_KEY` di sandbox dan `WEBHOOK_API_KEY` di backend. Isi `GITHUB_SANDBOX_OWNER` dan `GITHUB_SANDBOX_REPO` sesuai repo sandbox.

Untuk produksi, set `SANDBOX_BASE_URL` ke URL HTTPS sandbox yang dapat dijangkau backend; `FRONTEND_URL` dapat berupa beberapa origin yang dipisahkan koma, misalnya `https://triase.example.test, https://preview.example.test`.

Untuk PostgreSQL remote, unduh CA proyek Aiven lalu isi `DATABASE_CA_CERT` dengan PEM (newline asli atau escaped) atau base64 PEM. Driver runtime mengaktifkan verifikasi sertifikat. Fallback `ssl: "require"` tanpa CA hanya mengenkripsi koneksi tanpa memverifikasi identitas server. `DATABASE_CA_CERT` adalah konfigurasi runtime backend. Drizzle CLI membaca `DATABASE_URL` secara terpisah; gunakan koneksi CLI dengan TLS (minimal `sslmode=require`) dan verifikasi CA untuk migrasi production sesuai konfigurasi driver CLI.

## Menjalankan secara lokal

1. Dari root monorepo pada checkout baru, instal dependensi dan siapkan file konfigurasi.

   ```powershell
   bun install
   Copy-Item frontend/.env.example frontend/.env.local
   Copy-Item backend/.env.example backend/.env.local
   ```

2. Isi variabel lingkungan. Siapkan skema dan data sintetis di database khusus demo. Perintah seed mengosongkan data aplikasi yang ada dan mengisi ulang data demo.

   ```powershell
   bun run db:push
   bun run --cwd backend db:seed
   ```

3. Jalankan `bun run dev:be` dan `bun run dev:fe` dari root di terminal terpisah. Buka `http://localhost:3000`. Gunakan `http://localhost:4000/api/health` untuk memeriksa koneksi PostgreSQL.
4. Untuk demo webhook, siapkan `.env` dari `.env.example` di repo sandbox, lalu jalankan `bun run dev` dari root sandbox di terminal lain.

Pemeriksaan monorepo dapat dijalankan dengan `bun run typecheck:be`, `bun run typecheck:fe`, dan `bun run --cwd frontend lint`. Untuk deployment Vercel, gunakan proyek terpisah untuk `frontend/` dan `backend/` dengan akses ke source workspace bersama. Konfigurasi proyek menetapkan region `sin1`; backend default export `src/index.ts` memakai Node.js 22.x dan Fluid compute dengan `maxDuration: 300` detik. Verifikasi timeout fungsi yang benar-benar ter-deploy melalui Preview (keep-alive SSE tidak memperpanjang duration limit). Menurut [batas Vercel Functions](https://vercel.com/docs/functions/configuring-functions/duration), dengan Fluid compute Hobby mendukung maksimum 300 detik dan Pro 800 detik (batas lebih tinggi bergantung fitur/plan). [Panduan monorepo Vercel](https://vercel.com/docs/monorepos/monorepo-faq).

## Alur demo

1. Buka `/login` dan pilih **Demo Tech Lead**. Setelah seed, akun **Demo Developer** juga tersedia untuk meninjau alur dengan akses Developer.
2. Buat insiden lewat simulasi di **Incident Inbox** atau kirim laporan dari sandbox. Buka detailnya untuk melihat layanan, severity, dan SLA.
3. Mulai investigasi dan ikuti lima langkah di **Live Agent Trace**. Saat diagnosis siap, gunakan **Salin Prompt Fix** untuk membawa konteks ke coding agent.
4. Sebagai Tech Lead, tinjau draf di **Approval Gate** dan pilih aksi yang akan diproses. Jika publikasi dipilih dan berhasil, hasilnya muncul di `/status`.
5. Setelah approval menghasilkan MITIGATED, jalankan **Run Live Recovery Check**. Periksa tiga sampel health dan status PR bila terkait. Tech Lead dapat **Resolve** bila terverifikasi atau dengan konfirmasi eksplisit bila belum lengkap. Tulis Prevention Notes, arsipkan postmortem sebagai runbook bila diinginkan, lalu periksa /runbooks dan /audit-logs. Status MITIGATED dan HTTP 200 saja belum membuktikan patch sudah ter-deploy.

## Lisensi dan kredit

Lisensi proyek akan ditetapkan oleh tim. Lisensi paket tercatat di [docs/DEPENDENCIES.md](docs/DEPENDENCIES.md). Frontend berasal dari [triase-insiden-dev-fe](https://github.com/randuagasha/triase-insiden-dev-fe).
