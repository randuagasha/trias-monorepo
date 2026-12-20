# TRIASE

TRIASE membantu tim engineering menginvestigasi insiden, mengukur dampaknya, dan menyiapkan tindakan berdasarkan bukti. Agen AI mengumpulkan bukti dan menyusun draf. Tech Lead memegang keputusan untuk menerbitkan pembaruan status, membuka GitHub Issue, dan mengirim email klien. Proyek ini dikembangkan untuk Tech League 2026, kategori Software Development.

## Arsitektur

| Komponen | Peran | Port lokal bawaan |
| --- | --- | --- |
| `frontend/` | Next.js App Router, React, dan Tailwind CSS untuk workspace operasional dan halaman publik. Memanggil API lewat Eden Treaty dan membaca streaming investigasi lewat SSE. | `3000` |
| `backend/` | ElysiaJS dengan prefix `/api`, Drizzle ORM dan PostgreSQL untuk data, serta integrasi AI, GitHub, dan Resend. | `4000` |
| `triase-sandbox-shop` | Repo Bun terpisah berisi toko sintetis yang melaporkan kegagalan ke `POST /api/incidents/report`. Riwayat Git-nya menjadi sumber diff investigasi dan repo ini menerima GitHub Issue yang disetujui. | `4100` |

Kedua workspace memakai satu lockfile Bun. Kontrak API, lifecycle insiden, dan alur penyimpanan dijelaskan di [SPEC.md](SPEC.md) dan [docs/FLOW.md](docs/FLOW.md). Kode toko sintetis ada di [triase-sandbox-shop](https://github.com/RezaAdityaRamadhan26/triase-sandbox-shop).

## Fitur utama

| Fitur | Fungsi |
| --- | --- |
| Incident Inbox (`/incidents`) | Menampilkan insiden dari webhook, laporan pelanggan, atau simulasi. Daftar dapat difilter menurut status dan severity. |
| SLA & Escalation | Menghitung tenggat menurut severity, memprioritaskan insiden tereskalasi, dan mendukung eskalasi manual maupun otomatis. |
| Live SSE 5-Step AI Investigation | Mengalirkan progres parsing stack trace, registri layanan, pencarian runbook, diff GitHub, dan sintesis diagnosis. |
| HITL 3-Panel Approval Gate | Menampilkan bukti bersama draf tindakan. Tech Lead dapat memilih dan mengedit draf sebelum menyetujui atau menolak. Developer dapat meninjau. |
| Coding Agent Fix Prompt Generator | Menyusun prompt perbaikan yang dapat disalin dari bukti, diagnosis, dan usulan patch. |
| Public Status (`/status`) | Menampilkan kesehatan layanan, riwayat pembaruan, dan form laporan pelanggan tanpa login. |
| Service Registry (`/services`) | Menampilkan kritikalitas dan kesehatan layanan. Tech Lead dapat menambah atau mengubah entri. |
| Runbooks (`/runbooks`) | Mencari catatan resolusi dan membuka insiden asal. |
| Audit Logs (`/audit-logs`) | Menelusuri kejadian operasional dengan filter insiden dan detail metadata. |

## Prasyarat

- Git, Bun 1.4.5, dan Node.js 24.
- PostgreSQL khusus pengembangan atau demo. Backend memakai koneksi tanpa TLS untuk host lokal yang dikenali dan mewajibkan TLS untuk host remote.
- Untuk demo integrasi, siapkan penyedia API yang kompatibel dengan OpenAI, token GitHub yang dapat membaca isi repo sandbox dan membuat issue, serta kredensial Resend dan alamat pengirim yang telah dikonfigurasi.

## Variabel lingkungan

Semua nilai di bawah adalah contoh sintetis. Salin dari `.env.example` masing-masing workspace pada checkout baru dan isi nilai sebenarnya hanya di konfigurasi lokal. `DATABASE_URL` diperlukan untuk backend. Isi pengaturan AI, webhook, GitHub, dan Resend sesuai bagian demo yang akan dijalankan.

**`backend/.env.local`**

```dotenv
PORT=4000
DATABASE_URL=postgres://demo_user:example-password@127.0.0.1:5432/triase_demo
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

Gunakan nilai yang sama untuk `TRIASE_WEBHOOK_KEY` di sandbox dan `WEBHOOK_API_KEY` di backend. Isi `GITHUB_SANDBOX_OWNER` dan `GITHUB_SANDBOX_REPO` dengan repo sandbox yang dipakai untuk demo. Untuk PostgreSQL remote, sertakan `sslmode=require` pada `DATABASE_URL` agar Drizzle CLI juga memakai TLS.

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

Pemeriksaan monorepo dapat dijalankan dengan `bun run typecheck:be`, `bun run typecheck:fe`, dan `bun run --cwd frontend lint`. Untuk deployment Vercel, gunakan proyek terpisah untuk `frontend/` dan `backend/` dengan akses ke source workspace bersama. Konfigurasi proyek menetapkan region `sin1`, dan backend berjalan dengan runtime Node.js. [Panduan monorepo Vercel](https://vercel.com/docs/monorepos/monorepo-faq).

## Alur demo

1. Buka `/login` dan pilih **Demo Tech Lead**. Setelah seed, akun **Demo Developer** juga tersedia untuk meninjau alur dengan akses Developer.
2. Buat insiden lewat simulasi di **Incident Inbox** atau kirim laporan dari sandbox. Buka detailnya untuk melihat layanan, severity, dan SLA.
3. Mulai investigasi dan ikuti lima langkah di **Live Agent Trace**. Saat diagnosis siap, gunakan **Salin Prompt Fix** untuk membawa konteks ke coding agent.
4. Sebagai Tech Lead, tinjau draf di **Approval Gate** dan pilih aksi yang akan diproses. Jika publikasi dipilih dan berhasil, hasilnya muncul di `/status`.
5. Setelah mitigasi, tuntaskan insiden lewat **Resolve** dan pilih apakah hasilnya disimpan sebagai runbook. Periksa arsip di `/runbooks` dan riwayat aksi di `/audit-logs`.

## Lisensi dan kredit

Lisensi proyek akan ditetapkan oleh tim. Lisensi paket tercatat di [docs/DEPENDENCIES.md](docs/DEPENDENCIES.md). Frontend berasal dari [triase-insiden-dev-fe](https://github.com/randuagasha/triase-insiden-dev-fe).
