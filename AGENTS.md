# AGENTS.md — Panduan Kerja Engineering & AI Coding Agent (`trias-monorepo`)

Dokumen ini adalah aturan wajib bagi seluruh kontributor dan AI coding agent yang bekerja di repositori `https://github.com/randuagasha/trias-monorepo` (`frontend/` + `backend/`). Baca seluruh ketentuan sebelum menambah atau mengubah kode.

---

## 1. Standar Clean Code & Gaya Penulisan Natural (Human-Like)

* Tulis kode seperti engineer manusia sungguhan, bukan template generik:
  * Hindari komentar yang menjelaskan hal yang sudah jelas (contoh terlarang: `// return data` atau `// loop items`). Komentar hanya dipakai untuk menjelaskan *mengapa* (aturan bisnis, trade-off, atau batasan teknis).
  * Gunakan penamaan variabel, fungsi, dan file yang deskriptif, konsisten, dan idiomatis TypeScript (`camelCase` untuk variabel/fungsi, `PascalCase` untuk komponen/tipe, `kebab-case` untuk nama file).
  * Hindari *over-engineering* atau abstraksi berlapis untuk logika sederhana. Utamakan fungsi modular pendek dengan satu tanggung jawab jelas (*Single Responsibility*).
  * Gunakan *early return* untuk menghindari percabangan `if/else` bersarang terlalu dalam.
  * Dilarang memakai `any` secara sembarangan; gunakan tipe eksplisit, validasi skema Elysia (`t.*`), dan inferred types dari Drizzle ORM.
  * Hapus *dead code*, `console.log` sisa debugging, dan import yang tidak terpakai sebelum menyelesaikan tugas.

## 2. Protokol Pelaporan Wajib (Report-First Policy)

* Wajib melapor terlebih dahulu sebelum bertindak sepihak apabila menemukan:
  1. Bug, runtime error, kegagalan build/typecheck, atau perilaku tidak terduga pada kode existing.
  2. Konflik versi dependensi atau kendala kompatibilitas antara Bun, Next.js, ElysiaJS, Eden Treaty, Drizzle ORM, dan Vercel serverless.
  3. Ketidaksesuaian antara instruksi tugas dengan `SPEC.md`, skema database, atau kontrak API.
  4. Kebutuhan mengubah struktur folder, menambah dependensi baru, atau mengubah skema database secara destruktif.
* Format laporan singkat wajib:
  * **Masalah:** Penjelasan singkat + lokasi file & baris kode.
  * **Akar Penyebab:** Analisis teknis penyebab utamanya.
  * **Opsi Solusi:** 1–2 opsi perbaikan beserta risikonya, lalu tunggu konfirmasi pengguna.
* Dilarang menyembunyikan error dengan `try/catch` kosong, `@ts-ignore`, `@ts-nocheck`, atau memalsukan hasil agar terlihat berjalan.

## 3. Aturan Arsitektur Monorepo, Performa & Portabilitas

* **Batas Tegas `frontend/` vs `backend/`:**
  * Seluruh logika bisnis, query database, orkestrasi agen AI, dan panggilan API eksternal WAJIB berada di `backend/src/`.
  * `frontend/` berkomunikasi ke `backend/` melalui Eden Treaty (`api-client.ts`) menggunakan `import type { App }` agar kode server tidak bocor ke bundle browser.
  * Jangan mengubah atau menimpa komponen UI existing di `frontend/` tanpa diminta secara eksplisit.
* **Portabilitas Windows Lokal -> Vercel Linux + Aiven PostgreSQL:**
  * Di dalam `backend/src/` (kecuali `dev.ts`), DILARANG memakai API eksklusif runtime Bun (`Bun.file`, `Bun.sql`, `Bun.serve`, dll.) agar aman saat di-deploy ke Vercel.
  * Pastikan huruf besar/kecil (*case-sensitivity*) seluruh path import cocok 100% dengan nama file asli agar tidak gagal build di server Linux Vercel.
  * Gunakan singleton koneksi database di `backend/src/db/index.ts` dengan pool kecil (`max: 1`), `ssl: "require"`, dan `prepare: false`.
  * Jaga konfigurasi CORS di `backend/src/index.ts` agar hanya mengizinkan origin `FRONTEND_URL` dan lokal.
* **Minim Loading & Responsif:**
  * Alur kerja agen AI wajib mengalirkan progres per langkah dengan Server-Sent Events (SSE), bukan request blocking yang lama.
  * Jalankan *tool call* independen secara paralel memakai `Promise.all()`.
  * Pangkas konteks kode/diff yang dikirim ke LLM hanya pada bagian relevan (\~30–50 baris sekitar lokasi error).

## 4. Integritas Sistem AI Agent & Human-in-the-Loop

* **Dilarang Memalsukan (*Mock*) Integrasi Inti:** Query database, pemanggilan GitHub API (`@octokit/rest`), LLM tool calling, dan layanan email wajib berjalan nyata, bukan JSON statis pura-pura.
* **Kunci Ketat Human-in-the-Loop (HITL):**
  * *Read tools* (parse stack trace, baca commit/diff GitHub, query Service Impact Registry & Runbook) berjalan otonom.
  * *Write/External tools* (buat GitHub Issue/Draft PR, update `/status`, kirim email klien, trigger rollback) WAJIB terkunci pada status persisten `WAITING_APPROVAL` pada database.
  * Status persetujuan dan role (`TECH_LEAD`) WAJIB diverifikasi di backend sebelum eksekusi aksi kritis.
* **Batas Iterasi:** Batasi *agent loop* maksimal 5 langkah terarah dan pasang timeout tegas pada panggilan API eksternal.

## 5. Keamanan, Privasi Data & Kebersihan Repositori

* **Hanya Data Sintetis/Dummy:** Seluruh contoh insiden, nama pengguna, email klien, dan repo sandbox wajib fiktif/sintetis. Dilarang memasukkan data pribadi asli atau kredensial sungguhan.
* **Proteksi Rahasia:** Jangan hardcode API key, password DB, atau GitHub token di kode sumber. Selalu baca dari `process.env` dan perbarui `.env.example` tiap kali menambah variabel baru.
* **Keamanan Web & Agen:** Pisahkan input pengguna dari system instruction LLM untuk mencegah *prompt injection* melewati gerbang HITL, pasang rate limiter pada endpoint simulasi, dan jangan bocorkan stack trace internal server ke respons API publik.

## 6. Verifikasi, Dokumentasi & Aturan Ketat Git Commit (Tanpa Jejak AI)

* Jalankan typecheck pada workspace terkait setiap selesai mengubah fitur (dan build check pada perubahan besar).
* Setiap menambah atau mengubah modul inti, perbarui `docs/FLOW.md` (Input -> Endpoint/Fungsi -> Tabel DB -> Output) agar seluruh anggota tim menguasai alur kode.
* **Aturan Ketat Identitas Commit (WAJIB DIPATUHI):**
  * **DILARANG** menjalankan `git commit`, `git push`, `git push --force`, atau mengubah riwayat commit tanpa izin eksplisit dari pengguna.
  * Jika pengguna meminta membuat commit, **DILARANG KERAS** menambahkan trailer `Co-Authored-By:`, `Signed-off-by:`, footer `Generated with ...`, tautan/badge AI, atau menyebut nama agen/model AI apa pun (`Claude`, `Codex`, `Anthropic`, `OpenAI`, `Copilot`, `Gemini`, dll.) di dalam pesan commit maupun deskripsi PR.
  * **DILARANG** mengubah `git config user.name`, `git config user.email`, atau menggunakan flag `--author` agar commit tercatat atas nama agen atau bot. Seluruh commit wajib murni tercatat atas identitas Git lokal milik pengguna (tidak boleh muncul tampilan `username and claude` atau `username and codex` di GitHub).
  * Tulis pesan commit singkat, jelas, dan mengikuti format *Conventional Commits* standar (contoh: `feat(backend): add github diff tool for incident triage`).

## 7. Kesiapan Penjurian, Code Freeze & Kepatuhan Lomba

* **Config-Driven (Siap Code Freeze):** Seluruh API key, base URL, model utama, model fallback, target repo sandbox, dan batas rate limit WAJIB dikendalikan lewat environment variable. Sediakan fitur/endpoint "Reset Demo Data" untuk mereset data sintetis ke kondisi awal.
* **Transparansi Tool Calling di UI:** Setiap eksekusi tool agen wajib dicatat ke database (`step_order`, `tool_name`, `input_args`, `output_summary`, `duration_ms`, `status`) agar dapat diinspeksi di UI Live Agent Trace.
* **Akses Demo Tanpa Hambatan:** Halaman publik (landing/overview & `/status`) wajib bisa diakses tanpa login; halaman login wajib menyediakan tombol 1-klik Demo Credentials (Tech Lead & Developer).
* **Resilience & Idempotency:** Pasang validasi skema + maksimal 2x auto-retry untuk respons JSON LLM, UI fallback dengan tombol "Coba Lagi (Retry)", serta proteksi idempotency di transaksi DB pada aksi `Approve & Execute` agar double-click tidak membuat Issue/Email ganda.
* **Pelacakan Lisensi & Dependency:** Catat setiap penambahan paket utama (nama, versi, workspace, fungsi, lisensi MIT/Apache-2.0/ISC/BSD) di `docs/DEPENDENCIES.md`.
* **Konsistensi Bahasa:** Gunakan Bahasa Indonesia yang baik untuk teks UI, pesan error, dan draf komunikasi klien (istilah teknis asing yang lazim diperbolehkan).