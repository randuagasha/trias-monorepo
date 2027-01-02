# TRIASE

TRIASE membantu tim engineering menginvestigasi insiden, mengukur dampaknya, dan menyiapkan tindakan berdasarkan bukti. Agen AI mengumpulkan bukti dan menyusun draf. Tech Lead memegang keputusan untuk menerbitkan pembaruan status, membuka GitHub Issue atau Draft PR dengan regression test, dan mengirim email klien. Proyek ini dikembangkan untuk Tech League 2026, kategori Software Development.

## Arsitektur

| Komponen | Peran | Port lokal bawaan |
| --- | --- | --- |
| `frontend/` | Next.js App Router, React, dan Tailwind CSS untuk workspace operasional dan halaman publik. Memanggil API lewat Eden Treaty dan membaca streaming investigasi lewat SSE. | `3000` |
| `backend/` | ElysiaJS dengan prefix `/api`, Drizzle ORM dan PostgreSQL untuk data, serta integrasi AI, GitHub, dan SMTP. | `4000` |
| `triase-sandbox-shop` | Repo Bun terpisah berisi toko sintetis yang melaporkan kegagalan ke `POST /api/incidents/report`. Riwayat Git-nya menjadi sumber diff investigasi dan repo ini menerima GitHub Issue/Draft PR yang disetujui dan menyediakan GET /health untuk recovery check. | `4100` |

Kedua workspace memakai satu lockfile Bun. Kontrak API, lifecycle insiden, dan alur penyimpanan dijelaskan di [SPEC.md](SPEC.md) dan [docs/FLOW.md](docs/FLOW.md). Kode toko sintetis ada di [triase-sandbox-shop](https://github.com/RezaAdityaRamadhan26/triase-sandbox-shop).

## Fitur utama

| Fitur | Fungsi |
| --- | --- |
| Incident Inbox (`/incidents`) | Menampilkan insiden dari webhook, laporan pelanggan, atau simulasi khusus mode demo. Daftar dapat difilter menurut status dan severity. |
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
- PostgreSQL khusus pengembangan atau demo. Backend memakai koneksi tanpa TLS untuk host loopback dan mewajibkan TLS untuk host remote. Isi CA penyedia database untuk mengaktifkan verifikasi sertifikat.
- Untuk demo integrasi, siapkan penyedia API yang kompatibel dengan OpenAI, fine-grained PAT khusus repo sandbox dengan Contents dan Pull requests Read and write serta Issues Read and write, serta konfigurasi SMTP dan alamat pengirim yang telah dikonfigurasi.

## Variabel lingkungan

Semua nilai di bawah adalah contoh sintetis. Salin dari `.env.example` masing-masing workspace pada checkout baru dan isi nilai sebenarnya hanya di konfigurasi lokal. `DATABASE_URL` diperlukan untuk backend. Isi pengaturan AI, webhook, GitHub, dan SMTP sesuai bagian demo yang akan dijalankan.

**`backend/.env.local`**

```dotenv
PORT=4000
DATABASE_URL=postgres://app_user:example-password@127.0.0.1:5432/triase
TRIASE_DEMO_MODE=false
DEMO_DATABASE_URL=
DATABASE_CA_CERT=""
FRONTEND_URL=http://localhost:3000
AI_BASE_URL=https://ai.example.test/v1
AI_API_KEY=replace-with-ai-key
AI_MODEL=example-primary-model
AI_FALLBACK_MODEL=example-fallback-model
AI_INVESTIGATION_MODELS={}
AI_REQUEST_TIMEOUT_MS=45000
AI_LOW_CONFIDENCE_THRESHOLD=70
GITHUB_TOKEN=replace-with-github-token
GITHUB_SANDBOX_OWNER=example-owner
GITHUB_SANDBOX_REPO=example-sandbox-repo
SANDBOX_BASE_URL=http://localhost:4100
SMTP_HOST=smtp.example.test
SMTP_PORT=587
SMTP_SECURITY=starttls
SMTP_USER=replace-with-smtp-user
SMTP_PASS=replace-with-smtp-password
SMTP_FROM_EMAIL=no-reply@example.test
DEFAULT_CLIENT_EMAIL=client@example.test
TECH_LEAD_ALERT_EMAIL=lead@example.test
WEBHOOK_API_KEY=replace-with-shared-webhook-key
WEBHOOK_MAX_PER_MIN=120
AI_INVESTIGATIONS_PER_DAY=50
DEMO_RESET_SECRET=
RATE_LIMIT_MAX_PER_MIN=15
```

**`frontend/.env.local`**

```dotenv
NEXT_PUBLIC_TRIASE_DEMO_MODE=false
NEXT_PUBLIC_API_URL=http://localhost:4000
```

**`triase-sandbox-shop/.env`**

```dotenv
PORT=4100
SANDBOX_DEMO_MODE=false
TRIASE_API_URL=http://localhost:4000
TRIASE_WEBHOOK_KEY=replace-with-shared-webhook-key
```

Sandbox memakai `TRIASE_API_URL` (base URL backend tanpa suffix /api) dan menambahkan `/api/incidents/report` di reporter. Isi `TRIASE_WEBHOOK_KEY` di sandbox dengan kunci dari **Tim & Project**. Untuk project lama, `WEBHOOK_API_KEY` di backend tetap diterima. Isi `GITHUB_SANDBOX_OWNER` dan `GITHUB_SANDBOX_REPO` sesuai repo sandbox.

Untuk produksi, set `SANDBOX_BASE_URL` ke URL HTTPS sandbox yang dapat dijangkau backend; `FRONTEND_URL` dapat berupa beberapa origin yang dipisahkan koma, misalnya `https://triase.example.test, https://preview.example.test`.

Untuk PostgreSQL remote, gunakan CA dari penyedia database lalu isi `DATABASE_CA_CERT` dengan PEM (newline asli atau escaped) atau base64 PEM. Driver runtime mengaktifkan verifikasi sertifikat. Fallback `ssl: "require"` tanpa CA hanya mengenkripsi koneksi tanpa memverifikasi identitas server. `DATABASE_CA_CERT` adalah konfigurasi runtime backend. Drizzle CLI membaca `DATABASE_URL` secara terpisah; gunakan koneksi CLI dengan TLS (minimal `sslmode=require`) dan verifikasi CA untuk migrasi production sesuai konfigurasi driver CLI.

## Menjalankan secara lokal

1. Dari root monorepo pada checkout baru, instal dependensi dan siapkan file konfigurasi.

   ```powershell
   bun install
   Copy-Item frontend/.env.example frontend/.env.local
   Copy-Item backend/.env.example backend/.env.local
   ```

2. Gunakan DATABASE_URL untuk database baru yang kosong. Siapkan skema. `db:setup` menyiapkan project bawaan TRIASE dengan lima layanan sandbox. Project pengguna baru dimulai tanpa layanan. Setup dapat diulang tanpa menghapus data. Jika database lama berisi data sintetis, arsipkan dan pisahkan terlebih dahulu. Mengubah flag tidak menghapus riwayat.

   ```powershell
   bun run db:push
   bun run --cwd backend db:setup
   ```

3. Jalankan `bun run dev:be` dan `bun run dev:fe` dari root di terminal terpisah. Buka `http://localhost:3000`. Gunakan `http://localhost:4000/api/health` untuk memeriksa koneksi PostgreSQL. Saat menjalankan `next dev`, frontend akan memakai backend di port 4000 jika `NEXT_PUBLIC_API_URL` kosong.
4. Untuk webhook, siapkan `.env` dari `.env.example` di repo sandbox, lalu jalankan `bun run dev` dari root sandbox di terminal lain.

Pemeriksaan monorepo dapat dijalankan dengan `bun run typecheck:be`, `bun run typecheck:fe`, dan `bun run --cwd frontend lint`. Konfigurasi Vercel di root menjalankan frontend dan backend dalam satu deployment, dengan `/api/*` diarahkan ke backend. Untuk konfigurasi ini, biarkan `NEXT_PUBLIC_API_URL` kosong agar browser memakai origin yang sama. Jika backend terpisah, isi dengan alamat backend tanpa `/api`. Konfigurasi proyek menetapkan region `sin1`; backend default export `src/index.ts` memakai Node.js 22.x dan Fluid compute dengan `maxDuration: 300` detik. Verifikasi timeout fungsi yang benar-benar ter-deploy melalui Preview (keep-alive SSE tidak memperpanjang duration limit). Menurut [batas Vercel Functions](https://vercel.com/docs/functions/configuring-functions/duration), dengan Fluid compute Hobby mendukung maksimum 300 detik dan Pro 800 detik (batas lebih tinggi bergantung fitur/plan). [Panduan monorepo Vercel](https://vercel.com/docs/monorepos/monorepo-faq).

## Membuat project dan mengundang anggota

1. Buka `/register`, isi nama project, nama Anda, email, dan kata sandi. TRIASE membuat project dan membuka **Tim & Project** sebagai Tech Lead.
2. Masukkan email Developer yang belum terdaftar. Klik **Buat link**, salin, lalu kirim secara pribadi ke alamat yang diundang. Undangan ini dibagikan secara manual. Siapa pun yang memegang link dan mengetahui alamat tujuan bisa memakainya.
3. Developer membuka link, memasukkan alamat email yang sama, dan membuat kata sandi. Link berlaku 48 jam untuk satu pendaftaran. **Buat ulang** membatalkan link sebelumnya. **Batalkan** mencabut undangan yang masih aktif.
4. Buka **Layanan**, daftarkan layanan, lalu buat kunci webhook di **Tim & Project**. Simpan kunci di server aplikasi. Kirim laporan ke `POST /api/incidents/report` dengan header `x-webhook-key` dan slug yang sesuai. Rotasi mengganti kunci project. Kunci global lama hanya berlaku di project bawaan.
5. Bagikan alamat dari **Lihat status publik**. Halaman ini dapat diakses tanpa login dan menampilkan nama project, informasi layanan, dan pembaruan yang dipublikasikan.

Satu email hanya dapat terdaftar di satu project. Akun lama mempertahankan role dan project asal. Project baru memakai konfigurasi AI server dan bisa menerbitkan pembaruan status setelah persetujuan. GitHub, Agen Eksternal, email pelanggan, serta Recovery Check sandbox tetap khusus project bawaan. Pemulihan akun tersedia untuk semua project dengan konfigurasi email yang valid.

### Hubungkan website atau aplikasi

1. Masuk sebagai Tech Lead. Pilih **Tim & Project → Hubungkan aplikasi**. Tambahkan layanan atau pilih yang sudah ada. Nama, jalur dan deskripsi muncul di status publik. Gunakan jalur tanpa parameter rahasia.
2. Buat kunci project dan salin ke penyimpanan rahasia server. Kunci yang sama berlaku untuk seluruh layanan dalam project. Ganti atau cabut jika bocor. Setelah rotasi, ganti di semua pengirim dan periksa ulang setiap layanan. Jika masih menggunakan kunci global lama, rotasi terpisah dari pengaturan backend.
3. Jika aplikasi bisa mengirim webhook kustom, gunakan **Webhook bawaan**. Pilih pemicu error, POST, header `Content-Type: application/json`, header rahasia `x-webhook-key`, dan salin JSON uji. Jika belum ada pengirim, gunakan contoh **Node.js / Bun** atau **Python** di penanganan error server. Jangan menyimpan kunci dalam bundle web atau mengirim data pelanggan dan token. Untuk **Lereng Kopi**, reporter sudah tersedia. Pilih `checkout-api` dan simpan dua variabel server yang dicontohkan di dashboard.
4. **Cek pengiriman → Uji webhook** menguji kunci dan slug dari dashboard. Perintah PowerShell atau cURL di server pengirim menguji jalur dari luar dashboard. Keduanya memakai `testOnly: true` dan tidak membuat insiden. Pilih **Periksa lagi** untuk membaca hasil terbaru dari kunci aktif.
5. Untuk laporan sebenarnya, hapus `testOnly`, gunakan `serviceSlug` terdaftar, `title` 3–200 karakter dan `description` 5–4.000 karakter. Opsional `stackTrace` maksimal 12.000 karakter dan `affectedRequests` bilangan bulat nonnegatif. Saat HTTP 201, lihat `item.code` atau buka tautan insiden di dashboard. Jika ada mekanisme retry, gunakan satu `eventId` unik per kejadian (1–128 karakter huruf, angka, titik, garis bawah, tanda hubung atau titik dua). Pengiriman ulang berisi data sama mendapat HTTP 200 dan kode lama selama catatan audit masih ada. Konflik isi mendapat 409.

**Perubahan kompatibilitas** — Pengirim lama dengan slug kosong atau tidak terdaftar kini menerima 422. Daftarkan semua slug sebelum deploy. Panggilan server ke server hanya memerlukan kunci webhook. Header Authorization tambahan diperlakukan sebagai sesi Tech Lead dari project yang sama. Laporan pelanggan melalui halaman status tetap memakai jalur terpisah.

Default per project adalah 120 uji dan laporan baru per menit serta 50 investigasi AI otomatis per 24 jam berjalan. Sesuaikan `WEBHOOK_MAX_PER_MIN` dan `AI_INVESTIGATIONS_PER_DAY` di backend. Nilai 0 untuk kuota AI menghentikan investigasi otomatis. Investigasi yang sudah dimulai tetap dihitung jika provider gagal. Login dan pemulihan kata sandi masing-masing dibatasi hingga 15 permintaan per menit secara default (`RATE_LIMIT_MAX_PER_MIN`). Semua instance memakai penghitung PostgreSQL yang sama. Di Vercel, penghitung dipisahkan berdasarkan IP dari `x-vercel-forwarded-for`. Di luar Vercel, semua pengguna berbagi batas per operasi.

### Pemantauan integrasi

Tech Lead dapat membuka **Riwayat Aktivitas → Kegagalan integrasi** untuk melihat jumlah kegagalan webhook, email, dan AI selama 24 jam terakhir. Buka rincian untuk melihat delapan kejadian terbaru dan tautan insiden terkait. Panel diperbarui setiap menit saat tab aktif. Investigasi yang belum diperbarui selama 10 menit ditampilkan terpisah. Periksa detailnya sebelum mengambil tindakan. Tugas yang menunggu impor dari agen eksternal dikecualikan.

Jika email pemulihan belum siap, cek pengaturan SMTP dan alamat frontend. Panel memeriksa kelengkapan konfigurasi. Pastikan pengiriman lewat kotak masuk uji. Untuk laporan tanpa kunci valid atau gagal sebelum project dikenali, cari `integration_failure` pada log backend. Cari `monitor_write_failed` bila ada gangguan penulisan audit. Pemantauan ini belum mengirim notifikasi otomatis ke luar aplikasi.

### Pemulihan akun

Untuk menguji email di laptop, jalankan Mailpit dengan kedua port terikat ke loopback.

```powershell
docker run -d --name triase-mailpit -p 127.0.0.1:1025:1025 -p 127.0.0.1:8025:8025 axllent/mailpit:v1.27
```

Jika container sudah dibuat, gunakan `docker start triase-mailpit`. Isi konfigurasi backend untuk pengembangan.

```dotenv
SMTP_HOST=127.0.0.1
SMTP_PORT=1025
SMTP_SECURITY=none
SMTP_USER=
SMTP_PASS=
SMTP_FROM_EMAIL=no-reply@triase.test
```

Jalankan ulang backend. Ajukan reset memakai email akun TRIASE yang terdaftar, lalu buka [kotak masuk Mailpit](http://localhost:8025). Mailpit menangkap pesan lokal tanpa meneruskannya ke alamat penerima.

Untuk pengiriman sungguhan, isi `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURITY`, `SMTP_USER`, `SMTP_PASS`, dan `SMTP_FROM_EMAIL` dari penyedia SMTP. Gunakan `starttls` untuk port 587 atau `tls` untuk port 465 sesuai penyedia. `none` hanya tersedia untuk loopback tanpa autentikasi di pengembangan. Di Vercel, isi konfigurasi SMTP pada backend dan atur origin pertama `FRONTEND_URL` ke alamat HTTPS frontend yang tepercaya. Batasi link pemulihan ke domain tersebut dan nonaktifkan pelacakan klik jika penyedia menawarkannya.
- Pilih **Lupa kata sandi?** di `/login`. Tautan berlaku 15 menit dan hanya dapat digunakan sekali. Permintaan baru yang diterima setelah jeda 2 menit menggantikan tautan sebelumnya. Tanpa konfigurasi pengiriman, API mengembalikan 503. Respons permintaan umum tidak menjamin email diterima. Periksa kotak masuk Mailpit saat pengembangan atau log penyedia SMTP saat pengiriman sungguhan.
- Untuk mengganti kata sandi saat sudah masuk, pilih **Tim & Project → Ubah kata sandi saya**. Kedua alur membatalkan seluruh sesi dan tautan pemulihan akun itu. Login kembali dengan kata sandi baru. Akun demo bawaan tidak dapat diubah.

### Pembaruan database lama

Cadangkan database dan hentikan sementara penulisan saat pembaruan. Hanya untuk database lama yang **belum memiliki tabel projects**, jalankan [project-migration.sql](backend/src/db/project-migration.sql) **sekali** lewat SQL editor sebelum mengganti backend dan frontend. Jangan menjalankan `db:push` terlebih dahulu pada database lama. Migrasi memindahkan seluruh data lama secara logis ke project TRIASE, mempertahankan sesi dan role, dan membuat slug layanan unik di dalam tiap project. Pisahkan database demo seperti sebelumnya.

Untuk database yang sudah memiliki project, terapkan [recovery-migration.sql](backend/src/db/recovery-migration.sql) sebelum merilis backend ini. Skrip menambah tabel pemulihan dan indeks audit tanpa menghapus data. Uji di Preview dengan database terpisah, periksa konfigurasi email, lalu verifikasi dua role, penerimaan webhook dan login ulang. Jika rilis dibatalkan, tabel tambahan dapat tetap ada.

Sebelum rilis perbaikan QA, jalankan [qa-migration.sql](backend/src/db/qa-migration.sql) setelah migrasi di atas. Skrip menambahkan `services.archived_at`, tabel `rate_limit_hits`, dan dua indeks. Tanpa tabel ini, operasi yang membutuhkan pembatasan permintaan akan mengembalikan 503.

Uji regresi dengan database lokal kosong khusus pengujian berakhiran `_test`. Arahkan `DATABASE_URL` dan `PROJECT_TEST_DATABASE_URL` ke database uji yang sama, nonaktifkan mode demo, lalu jalankan `bun run --cwd backend db:push` dan `bun backend/project.integration.mjs`. Pengujian menambahkan akun dan data sintetis ke database tersebut.

Untuk tes integrasi tambahan, gunakan database lokal sekali pakai tanpa kredensial layanan eksternal. Jalankan server backend uji dengan `WEBHOOK_MAX_PER_MIN=3` dan `AI_INVESTIGATIONS_PER_DAY=0`. Di terminal tes, arahkan `DATABASE_URL` ke database uji dan `TRIASE_TEST_API_URL` ke server uji lokal (contohnya `http://localhost:4439`). Set `TRIASE_TEST_RECOVERY=true`, `TRIASE_TEST_LIMITS=true`, dan `TRIASE_TEST_MONITORING=true` lalu jalankan `bun --no-env-file test backend --timeout 30000`. Jangan gunakan database yang berisi akun asli.

## Menghubungkan toko

Untuk project baru, tambahkan layanan dengan slug `checkout-api` sebelum mengirim laporan. Pastikan server toko menggunakan kunci webhook project yang benar.

Kirim pesanan ke toko dari PowerShell. Gunakan data uji dan endpoint lokal.

```powershell
$body = @{ orderId="ORD-101"; customerRef="shop-101"; amount=100000; couponCodes=@("HEMAT60","HEMAT50") } | ConvertTo-Json
Invoke-RestMethod http://localhost:4100/api/checkout -Method Post -ContentType application/json -Body $body
```

Selama bug harga masih ada, respons HTTP 500 akan disertai laporan ke backend melalui webhook. Cek `/incidents` untuk insiden checkout-api. Satu kupon HEMAT60 saja menghasilkan total 40000. Sandbox tetap aplikasi uji, tanpa pembayaran sungguhan.

## Alur demo

Hanya untuk lingkungan juri yang terpisah. Gunakan `TRIASE_DEMO_MODE=true`, `DEMO_DATABASE_URL` dengan nama database berakhiran `_demo`, dan `NEXT_PUBLIC_TRIASE_DEMO_MODE=true` sebelum build frontend. Jalankan `bun run db:push` lalu `bun run --cwd backend db:seed`. Seed dan reset menghapus data operasional demo. Backend menonaktifkan mode demo di Vercel Production. Untuk trigger debug di toko, atur `SANDBOX_DEMO_MODE=true` dan `SANDBOX_DEBUG_KEY`. Pisahkan URL, webhook key, token GitHub dan tujuan email dari produksi. Jangan hubungkan demo publik ke integrasi produksi.


1. Buka `/login` dan pilih **Demo Tech Lead**. Setelah seed, akun **Demo Developer** juga tersedia untuk meninjau alur dengan akses Developer.
2. Buat insiden lewat simulasi di **Incident Inbox** atau kirim laporan dari sandbox. Buka detailnya untuk melihat layanan, severity, dan SLA.
3. Mulai investigasi dan ikuti lima langkah di **Live Agent Trace**. Saat diagnosis siap, gunakan **Salin Prompt Fix** untuk membawa konteks ke coding agent.
4. Sebagai Tech Lead, tinjau draf di **Approval Gate** dan pilih aksi yang akan diproses. Jika publikasi dipilih dan berhasil, hasilnya muncul di `/status`.
5. Setelah approval menghasilkan MITIGATED, jalankan **Run Live Recovery Check**. Periksa tiga sampel health dan status PR bila terkait. Tech Lead dapat **Resolve** bila terverifikasi atau dengan konfirmasi eksplisit bila belum lengkap. Tulis Prevention Notes, arsipkan postmortem sebagai runbook bila diinginkan, lalu periksa /runbooks dan /audit-logs. Status MITIGATED dan HTTP 200 saja belum membuktikan patch sudah ter-deploy.

## Pemilihan model investigasi

Pada insiden Baru atau Ditolak, panel **Langkah berikutnya** menampilkan model dan reasoning. Pilihannya mengikuti konfigurasi API. Jika hanya ada satu pilihan, panel langsung menampilkan nilainya. Tugas eksternal yang sudah berjalan tetap bisa diselesaikan.

Untuk menampilkan seluruh katalog 9Router, isi `AI_INVESTIGATION_MODELS=router` di backend. Katalog dari `AI_BASE_URL/models` memakai API key server dan disimpan di memori selama lima menit. Semua anggota yang dapat memulai investigasi bisa memakai seluruh model di katalog, termasuk model berbayar jika diizinkan provider. Katalog tidak menjamin akses paket atau kuota. TRIASE hanya menawarkan level yang dilaporkan router dan mengirimnya sebagai `reasoning_effort`. Jika katalog gagal dimuat, model utama tetap tersedia.

Untuk membatasi pilihan secara manual, atur `AI_INVESTIGATION_MODELS` sebagai JSON di backend. Pakai ID yang tersedia di endpoint `AI_BASE_URL` dengan akses API yang sesuai. Contoh ini menggunakan ID placeholder. Isi `reasoningEfforts` hanya dengan level `none`, `minimal`, `low`, `medium`, `high`, `xhigh`, dan `max` yang didukung endpoint untuk ID tersebut. Biarkan kosong jika endpoint hanya menyediakan level bawaan.

```dotenv
AI_INVESTIGATION_MODELS='{"deepseek-v4.1-flash":{"id":"example-provider/model-id","reasoningEfforts":["high"]}}'
```

Key yang dikenali adalah `deepseek-v4.1-flash`, `glm-5.3-flash`, `glm-5.3`, `kimi-k2.7-code`, `qwen-3.8-flash`, `qwen-4-max`, `minimax-m4`, `kimi-k3.2-flash`, `deepseek-v4-pro`, dan `kimi-k3.1-pro`. Pastikan model utama dan cadangan juga sudah diuji. Restart backend setelah mengubah daftar.

## Lisensi dan kredit

Lisensi proyek akan ditetapkan oleh tim. Lisensi paket tercatat di [docs/DEPENDENCIES.md](docs/DEPENDENCIES.md). Frontend berasal dari [triase-insiden-dev-fe](https://github.com/randuagasha/triase-insiden-dev-fe).
