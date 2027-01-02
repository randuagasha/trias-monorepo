# Spesifikasi Teknis TRIASE

## 1. Ringkasan Produk & Pembeda

**TRIASE** adalah platform *AI-assisted DevOps Incident Investigation & Response* yang mengubah kegagalan produksi menjadi bukti forensik terstruktur, analisis akar masalah (*root cause analysis*), dan paket remediasi siap eksekusi dengan kendali persetujuan manusia.

Pembeda utama TRIASE:
1. **Business-Impact Aware:** Setiap insiden dipetakan terhadap *Service Impact Registry* (`P0`–`P3`), sehingga tingkat keparahan dan prioritas investigasi langsung mencerminkan dampak bisnis layanan (misalnya `checkout-api` `P0` vs `notification-service` `P2`).
2. **Dual Input (Webhook & Laporan Klien):** Insiden dapat masuk otomatis dari telemetry/webhook aplikasi, simulasi terkontrol, maupun laporan klien non-teknis, lalu dinormalisasi ke pipeline investigasi yang sama.
3. **Unified Human-in-the-Loop (HITL) Gate:** Agen AI berjalan otonom hanya untuk *read tools* (mengumpulkan bukti, membaca diff commit, mencocokkan runbook). Seluruh aksi eksternal (*write tools* seperti membuat GitHub Issue atau Draft PR, memperbarui halaman `/status`, dan mengirim email klien) terkunci pada status persisten `WAITING_APPROVAL` dan hanya boleh dieksekusi oleh `TECH_LEAD`.

---

## 2. Arsitektur Sistem

- **Monorepo:** `frontend/` (Next.js App Router, Tailwind CSS, GSAP, Motion) dan `backend/` (ElysiaJS + Drizzle ORM).
- **Kontrak API Bertipe:** `frontend/lib/api-client.ts` menggunakan Eden Treaty dengan `import type { App }` dari `@triase/backend/src/index`.
- **Database:** PostgreSQL (produksi di Neon) dengan koneksi singleton (`max: 1`, `prepare: false`). Host loopback memakai `ssl: false`. Host remote memakai TLS; `DATABASE_CA_CERT` opsional mendukung PEM (termasuk newline escaped) atau base64 PEM dan mengaktifkan verifikasi sertifikat dengan `rejectUnauthorized: true`. Jika kosong, fallback `ssl: "require"` mengenkripsi koneksi tanpa verifikasi identitas sertifikat. Gunakan CA yang sesuai dengan penyedia database.
- **Deployment:** Vercel menjalankan frontend dan backend dalam satu deployment. Konfigurasi di root meneruskan `/api/*` ke backend. Browser memakai origin yang sama jika `NEXT_PUBLIC_API_URL` kosong. `FRONTEND_URL` memuat daftar origin yang diizinkan, dipisahkan koma.
- **Sandbox:** server HTTP Bun terpisah, melaporkan error ke `TRIASE_API_URL` + `/api/incidents/report` dengan `TRIASE_WEBHOOK_KEY` dari Tim & Project. Kunci global `WEBHOOK_API_KEY` hanya berlaku untuk project bawaan. Backend memakai `SANDBOX_BASE_URL` untuk probe GET /health.
- **Autentikasi:** Sesi berbasis *Bearer Token* (`Authorization: Bearer <token>`) yang hash-nya disimpan di tabel `sessions`, sehingga bebas kendala cookie lintas domain.
- **Streaming & Transparansi:** Progres investigasi agen dialirkan via Server-Sent Events (SSE) dan setiap langkah tool dicatat ke tabel `agent_steps`. SSE mengirim keep-alive setiap 10 detik.

---

## 3. State Machine Insiden

```text
OPEN
  └─▶ INVESTIGATING
        └─▶ WAITING_APPROVAL
              ├─▶ EXECUTING ─▶ MITIGATED ─▶ RESOLVED
              └─▶ REJECTED  (ditolak Tech Lead; dapat diinvestigasi ulang)
```

| Status | Deskripsi |
| --- | --- |
| `OPEN` | Insiden baru tercatat dari webhook, laporan klien, atau simulasi. |
| `INVESTIGATING` | Agen AI sedang menjalankan *read tools* untuk mengumpulkan bukti dan menyusun diagnosis. |
| `WAITING_APPROVAL` | Diagnosis dan draf aksi eksternal siap; menunggu keputusan `TECH_LEAD`. |
| `EXECUTING` | `TECH_LEAD` menyetujui; sistem mengeksekusi aksi eksternal secara idempoten. |
| `MITIGATED` | Minimal satu aksi approval berhasil; waktu `mitigatedAt` dicatat. Draft PR yang masih terbuka belum membuktikan perbaikan telah diterapkan. Recovery check dilakukan pada tahap ini. |
| `RESOLVED` | Tech Lead menutup insiden setelah recovery check lulus dan PR terkait terverifikasi merged (jika ada), atau dengan konfirmasi eksplisit bahwa verifikasi belum lengkap. `resolvedAt` dan postmortem disimpan; arsip runbook opsional. |
| `REJECTED` | Paket persetujuan ditolak oleh `TECH_LEAD` beserta `rejection_reason`. |

---

## 4. Role-Based Access Control (RBAC)

### Batas akses project

Satu instalasi melayani banyak project. Setiap akun bergabung dengan satu project dan email unik di seluruh instalasi. Backend mengambil project dari sesi. Akses ke approval dan langkah investigasi mengikuti project insiden terkait.

- Pendaftaran mandiri membuat project kosong dan sesi Tech Lead. Dari `/team`, Tech Lead mendaftarkan layanan, membuat kunci webhook dan mengundang Developer melalui tautan sekali pakai yang terikat ke email.
- Project baru dapat menjalankan investigasi AI dan menerbitkan status dengan persetujuan Tech Lead. GitHub, Agen Eksternal, email pelanggan dan pemeriksaan pemulihan sandbox khusus project bawaan. Pemulihan kata sandi melalui SMTP tersedia untuk semua project.
- Login demo, simulasi dan reset hanya tersedia dalam mode demo dengan database terpisah. Di produksi endpoint tersebut mengembalikan 404. Skenario demo di bagian 8 memakai lingkungan terpisah ini.

### Hak akses dalam project

| Role | Hak Akses | Batasan |
| --- | --- | --- |
| `TECH_LEAD` | Akses penuh baca seluruh modul, mengelola registri layanan (`POST`/`PATCH /api/services`), melakukan eskalasi insiden, menyetujui/menolak `approval_requests`, memverifikasi pemulihan, menuntaskan insiden (`resolve`), serta menjalankan `POST /api/demo/reset`. | Semua aksi kritis dicatat ke `audit_logs`. |
| `DEVELOPER` | Akses baca insiden, layanan, runbook, audit log, serta dapat memicu simulasi insiden, mengirim laporan insiden, menjalankan investigasi AI, recovery check, dan melakukan eskalasi insiden (`POST /api/incidents/:id/escalate`). | Dilarang melakukan *Approve/Reject* aksi eksternal, menuntaskan insiden (`resolve`), mengubah registri layanan, atau mereset data demo (`403 Forbidden`). |
| Publik (Tanpa Login) | Mengakses landing page (`/`), halaman status publik (`/status` via `GET /api/status`), endpoint kesehatan (`GET /api/health`), serta mengirim laporan gangguan publik (`POST /api/status/report`). | Tidak dapat mengakses data internal insiden; akses mutasi terbatas hanya pada `POST /api/status/report` yang dilindungi *rate limiter*. |

---

## 5. Skema Database & Relasi

Skema PostgreSQL didefinisikan di [schema.ts](backend/src/db/schema.ts). Tabel berikut merangkum kolom utama.

| Tabel | Kolom Utama | Relasi |
| --- | --- | --- |
| `health_checks` | `id`, `checked_at` | Mandiri (verifikasi koneksi DB). |
| `projects` | `id`, `name`, `webhook_hash` | Menentukan ruang lingkup layanan dan anggota. |
| `invitations` | `id`, `project_id`, `email`, `token_hash`, `expires_at` | Unik per pasangan project dan email. |
| `password_resets` | `user_id`, `token_hash`, `requested_at`, `expires_at` | Satu tautan aktif per akun. |
| `rate_limit_hits` | `id`, `bucket`, `hit_at` | Penghitung lintas instance per operasi dan IP di Vercel. |
| `users` | `id`, `project_id`, `email` (unique), `name`, `role` (`TECH_LEAD` \| `DEVELOPER`), `password_hash`, `created_at` | Direferensikan oleh `sessions`, `approval_requests.decided_by`, `audit_logs.actor_id`. |
| `sessions` | `id`, `user_id`, `token_hash` (unique), `expires_at`, `created_at` | `user_id` → `users.id` (`onDelete: cascade`). |
| `services` | `id`, `project_id`, `slug` (unik dalam project), `archived_at`, `name`, `endpoint_path`, `criticality` (`P0`–`P3`), `health_status` (`OPERATIONAL` \| `DEGRADED` \| `OUTAGE`), `description`, `updated_at` | Direferensikan oleh `incidents`, `status_updates`, `runbooks`. |
| `incidents` | `id`, `project_id`, `code` (unique, mis. `TR-0814-CHK`), `source` (`WEBHOOK` \| `CLIENT_REPORT` \| `SIMULATION`), `title`, `description`, `service_id`, `status`, `severity`, `stack_trace`, `commit_sha`, `root_cause`, `confidence` (0–100), `proposed_patch`, `immediate_mitigation`, `github_evidence` (jsonb), `matched_runbooks` (jsonb), `mitigated_at`, `resolved_at`, `recovery_check` (jsonb), `postmortem` (jsonb), `affected_requests`, `escalated_at`, `escalation_reason`, `escalation_source` (`AI_LOW_CONFIDENCE` \| `TOOL_FAILURE` \| `SLA_BREACH` \| `MANUAL_ESCALATION`), `created_at`, `updated_at` | `service_id` → `services.id` (`onDelete: set null`). |
| `agent_steps` | `id`, `incident_id`, `step_order`, `tool_name`, `access` (`read` \| `write`), `input_args` (jsonb), `output_summary`, `duration_ms`, `status` (`RUNNING` \| `COMPLETE` \| `FAILED` \| `REVIEW`), `created_at` | `incident_id` → `incidents.id` (`onDelete: cascade`). |
| `approval_requests` | `id`, `incident_id`, `status` (`PENDING` \| `APPROVED` \| `EXECUTING` \| `EXECUTED` \| `REJECTED`), `actions_config` (jsonb), `github_issue_title`, `github_issue_body`, `status_page_draft`, `client_email_draft`, `pr_draft` (jsonb, nullable), `decided_by`, `decided_at`, `rejection_reason`, `external_refs` (jsonb), `created_at`, `updated_at` | `incident_id` → `incidents.id` (`onDelete: cascade`), `decided_by` → `users.id` (`onDelete: set null`). |
| `status_updates` | `id`, `project_id`, `incident_id`, `service_id`, `title`, `message`, `state` (`INVESTIGATING` \| `IDENTIFIED` \| `MONITORING` \| `RESOLVED`), `is_public`, `published_at` | `incident_id` → `incidents.id` (`onDelete: set null`), `service_id` → `services.id` (`onDelete: set null`). |
| `runbooks` | `id`, `project_id`, `title`, `service_id`, `symptom_pattern`, `root_cause_summary`, `resolution_steps`, `source_incident_id`, `created_at` | `service_id` → `services.id` (`onDelete: set null`), `source_incident_id` → `incidents.id` (`onDelete: set null`). |
| `audit_logs` | `id`, `project_id`, `actor_id`, `actor_role`, `incident_id`, `action`, `metadata` (jsonb), `created_at` | `actor_id` → `users.id` (`onDelete: set null`), `incident_id` → `incidents.id` (`onDelete: set null`). |

Kolom Batch 2A–2C bersifat nullable untuk kompatibilitas data lama. `ApprovalPrDraft` memuat `title`, `body`, `targetFilePath`, `updatedFileContent`, `testFilePath`, dan `testFileContent`. `actions_config.createDraftPr` opsional, sementara `external_refs` dapat menyimpan `githubPrUrl`, `githubPrNumber`, dan `githubPrBranch`.

---

## 6. Kontrak Endpoint API

Base path: `/api`. Autentikasi menggunakan header `Authorization: Bearer <token>`.

### Autentikasi (`/api/auth/*`)
- `POST /api/auth/register` menerima `{ name, email, password, projectName }` untuk membuat project sebagai `TECH_LEAD`. Jika diundang, ganti `projectName` dengan `inviteToken` untuk bergabung sebagai `DEVELOPER`. Respons sukses 201 berisi `{ token, user }`. Email duplikat ditolak dengan 409.
- `POST /api/team/invitations` membuat undangan. `POST /api/team/preview` memeriksa token sebelum pendaftaran. Server menyimpan hash token dan mengonsumsi undangan saat pendaftaran berhasil.
- `POST /api/auth/forgot-password` meminta tautan pemulihan. `POST /api/auth/reset-password` mengganti kata sandi dan mencabut semua sesi. Batas bawaan untuk operasi yang memakai `RATE_LIMIT_MAX_PER_MIN` adalah 15 permintaan per menit per operasi dan IP di Vercel.
- `POST /api/auth/login` — Body `{ email, password }`. Mengembalikan `{ token, user }`.
- `POST /api/auth/demo-login` — Body `{ role: "TECH_LEAD" | "DEVELOPER" }`. Login 1-klik akun demo sintetis; mengembalikan `{ token, user }`.
- `GET /api/auth/me` — Memvalidasi Bearer token; mengembalikan `{ user }`.
- `POST /api/auth/logout` — Menghapus sesi aktif dari tabel `sessions`.

### Insiden (`/api/incidents/*`)
- `GET /api/incidents` — Auth wajib. Query opsional `?status=&severity=`. Mengembalikan daftar insiden (insiden aktif yang tereskalasi diprioritaskan paling atas, diikuti terbaru) beserta ringkasan layanan dan kalkulasi `sla` dinamis (`P0`: 15 mnt, `P1`: 30 mnt, `P2`: 120 mnt, `P3`: 1440 mnt dihitung dari `created_at` tanpa cron job; status terminal memakai timestamp mitigasi/resolusi agar pelanggaran SLA historis tidak hilang. Data lama tanpa timestamp fallback MET).
- `GET /api/incidents/:id` — Auth wajib. Mengembalikan detail insiden (termasuk status eskalasi & `sla`) beserta `service`, `agentSteps`, `approvalRequests`, bukti terstruktur `githubEvidence`, `matchedRunbooks`, `immediateMitigation`, timestamp `mitigatedAt`/`resolvedAt`, `recoveryCheck`, dan `postmortem`.
- `POST /api/incidents/simulate` — Auth wajib. **Dilindungi rate limiter** berbasis `RATE_LIMIT_MAX_PER_MIN`. Memicu insiden simulasi (`OPEN`).
- `POST /api/incidents/report` — Auth wajib (`DEVELOPER`/`TECH_LEAD`) untuk laporan internal. Webhook menggunakan `x-webhook-key` milik project dan `serviceSlug` layanan aktif. Slug kosong, asing atau diarsipkan ditolak dengan 422. Gunakan `testOnly: true` untuk uji koneksi tanpa insiden.
- `POST /api/incidents/:id/investigate` — Auth wajib (`TECH_LEAD` atau `DEVELOPER`). Mengalirkan progres investigasi AI secara real-time via Server-Sent Events (SSE menggunakan `fetch` + `ReadableStream` dengan header `Authorization: Bearer`). Endpoint ini juga digunakan untuk *re-investigate* (dari status `REJECTED`) maupun *retry* jika langkah sebelumnya gagal. Saat transisi atomik ke INVESTIGATING, kosongkan diagnosis lama (`rootCause`, `confidence`, `proposedPatch`), bukti terstruktur, timestamp, recovery check, dan postmortem.
- `POST /api/incidents/:id/escalate` — Auth wajib (`DEVELOPER` atau `TECH_LEAD`). Body `{ reason: string }`. Mengekskalasi insiden berstatus `OPEN` atau `WAITING_APPROVAL` secara **idempoten** (`escalated_at IS NULL`), mengirim peringatan email ke `TECH_LEAD_ALERT_EMAIL`, dan mencatat ke `audit_logs`.
- `POST /api/incidents/:id/verify-recovery` — Auth wajib (Developer/Tech Lead), khusus insiden MITIGATED. Tiga GET /health ke `SANDBOX_BASE_URL` dengan timeout 5 detik per sampel dan pengecekan PR terkait secara read-only. Mengembalikan `200 { item, recoveryCheck }` dengan hasil PASSED hanya jika 3/3 respons berhasil; FAILED bila ada kegagalan. Status insiden tetap MITIGATED. Hasil tersimpan dan diaudit.
- `POST /api/incidents/:id/resolve` — Khusus TECH_LEAD. Body opsional `{ saveAsRunbook?: boolean, runbookTitle?: string, preventionNotes?: string, confirmUnverified?: boolean }`. Tolak 409 jika probe belum lulus atau PR terkait belum terverifikasi merged, kecuali konfirmasi manual eksplisit. Simpan RESOLVED, resolvedAt, postmortem, audit, dan runbook opsional. Kesehatan layanan OPERATIONAL hanya bila tidak ada insiden aktif lain; jika masih ada P0, OUTAGE, atau DEGRADED untuk insiden aktif lainnya. Publikasikan status update yang mencerminkan kondisi tersebut.

### Persetujuan (`/api/approvals/*`)
- `GET /api/approvals` — Auth wajib. Daftar permintaan persetujuan beserta ringkasan insiden (termasuk info eskalasi & `sla`) dan layanan terkait.
- `POST /api/approvals/:id/approve` — Khusus `TECH_LEAD`. Menerima body opsional agar Tech Lead dapat memilih aksi serta menyunting draf sebelum eksekusi:
  `{ actionsConfig?: { createGithubIssue: boolean, updateStatusPage: boolean, sendClientEmail: boolean, createDraftPr?: boolean }, targetHealth?: "DEGRADED" | "OUTAGE", prDraft?: ApprovalPrDraft, githubIssueTitle?: string, githubIssueBody?: string, statusPageDraft?: string, clientEmailDraft?: string, clientEmailRecipient?: string }`.
  Tech Lead dapat memilih `targetHealth` saat menerbitkan status untuk insiden dengan layanan terkait. Sistem menyarankan `OUTAGE` untuk P0 atau layanan yang sudah padam, dan `DEGRADED` untuk kondisi lainnya.
  Tolak 400 jika tanpa aksi valid. Transaksi mengunci PENDING → EXECUTING dan aksi eksternal dijalankan setelahnya; bila minimal satu aksi berhasil, approval menjadi EXECUTED dan insiden MITIGATED dengan mitigatedAt. Jika semua aksi terpilih gagal, kembali PENDING/WAITING_APPROVAL dengan 502. Permintaan duplikat ditolak 409.
- `POST /api/approvals/:id/reject` — Khusus `TECH_LEAD`. Body wajib `{ rejectionReason: string }`. Mengubah status `approval_requests` menjadi `REJECTED` dan status insiden menjadi `REJECTED`.

### Registri Layanan (`/api/services/*`)
- `GET /api/services` menampilkan layanan aktif dalam project pengguna.
- `GET /api/services/archived` dan `PATCH /api/services/:id/archive` khusus Tech Lead. Kirim `{ archived: true }` untuk mengarsipkan atau `false` untuk memulihkan. Insiden aktif menghalangi pengarsipan (409). Riwayat dan slug dipertahankan.
- `POST /api/services` — Khusus `TECH_LEAD`. Menambahkan layanan baru ke registri.
- `PATCH /api/services/:id` — Khusus `TECH_LEAD`. Memperbarui kritikalitas, status kesehatan, endpoint, atau deskripsi layanan.

### Status Publik (`/api/status/*`)

Gunakan `projectId` pada query GET atau body POST untuk memilih project. Tanpa ID, server memakai project bawaan. Daftar layanan hanya memuat layanan aktif.

- `GET /api/status` — **Publik (tanpa login)**. Mengembalikan ringkasan status layanan (`overallStatus`, `services`) dan daftar `statusUpdates` publik terbaru.
- `POST /api/status/report` — **Publik (tanpa login, dilindungi rate limiter berbasis `RATE_LIMIT_MAX_PER_MIN`)**. Memungkinkan pelanggan di halaman `/status` mengirim laporan gangguan non-teknis (`source: "CLIENT_REPORT"`, status `OPEN`) tanpa membuka data internal insiden.

### Runbooks (`/api/runbooks/*`)
- `GET /api/runbooks` — Auth wajib. Mendukung pencarian `?q=` pada judul, pola gejala, ringkasan akar masalah, dan langkah resolusi.

### Audit Logs (`/api/audit-logs/*`)
- `GET /api/audit-logs` — Auth wajib. Daftar jejak audit terurut terbaru; mendukung filter `?incidentId=`.

### Reset Demo (`/api/demo/reset`)
- `POST /api/demo/reset` — Khusus `TECH_LEAD` **atau** header `x-demo-reset-secret` yang cocok dengan `process.env.DEMO_RESET_SECRET`. Mereset dan mengisi ulang seluruh data demo sintetis ke kondisi awal.

---

## 7. Daftar Tool Calling: Read vs Write

### Read Tools (Otonom — berjalan pada tahap `INVESTIGATING`)
1. `parse_stack_trace` — Mengekstrak file, baris error, tipe exception, dan layanan asal dari stack trace.
2. `fetch_github_diff` — Mengambil diff commit terbaru yang relevan (~30–50 baris) dari repositori sandbox. Bila file cocok tersedia, baca snapshot teks file utuh (maks. 20 KiB); validasi path dan simpan SHA sumber. Bukti diff dan runbook disimpan secara terstruktur.
3. `query_service_registry` — Membaca kritikalitas (`P0`–`P3`) dan dependensi layanan dari tabel `services`.
4. `search_runbooks` — Mencari pola insiden historis di tabel `runbooks` untuk mempercepat diagnosis.

### Write / External Tools (Terkunci `WAITING_APPROVAL` — wajib disetujui `TECH_LEAD`)
1. `create_github_issue` — Membuat GitHub Issue pada repositori sandbox menggunakan `@octokit/rest`.
2. `publish_status_update` — Menulis entri baru ke `status_updates` dan memperbarui `services.health_status` untuk halaman publik `/status`.
3. `send_client_email` — Mengirim notifikasi insiden ke alamat klien sintetis melalui SMTP.
4. `create_draft_pr` — Setelah persetujuan, verifikasi SHA sumber, buat branch unik, commit perubahan sumber dan regression test Bun/TypeScript, buka Draft PR, dan simpan tautan/nomor/branch. Tidak melakukan auto-merge. Pemeriksaan PR saat recovery terpisah dan read-only.

### Guardrail & Ketahanan Eksekusi
- **Batas Iterasi:** Maksimal **5 langkah** (*iterations*) per sesi investigasi agen.
- **Eksekusi Paralel:** *Read tools* independen (misalnya `query_service_registry`, `search_runbooks`, dan `fetch_github_diff`) dijalankan secara paralel menggunakan `Promise.all()`. Step 5 memisahkan diagnosis dan pembuatan draf PR/tes menjadi dua panggilan paralel. Kegagalan draf PR non-fatal; diagnosis tetap tersimpan dengan prDraft null.
- **Pemangkasan Konteks:** Diff kode dari GitHub dipangkas hanya ~30–50 baris di sekitar lokasi error agar hemat token dan fokus.
- **Resilience Output LLM:** Validasi skema output JSON dari LLM dengan maksimal **2× auto-retry** jika format rusak, disertai fallback otomatis ke `AI_FALLBACK_MODEL` apabila model utama gagal atau terkena *rate limit*.
- **Timeout & Keamanan Prompt:** Timeout tegas diterapkan pada seluruh panggilan eksternal (LLM default 45 detik melalui AI_REQUEST_TIMEOUT_MS, GitHub API, SMTP), serta pemisahan tegas antara *system instruction* dan *user input* untuk mencegah *prompt injection*.
- **Auto-Escalation & SLA Tracking:** Target SLA dihitung dinamis dari `created_at` berdasarkan `severity` (`P0` = 15 mnt, `P1` = 30 mnt, `P2` = 120 mnt, `P3` = 1440 mnt). Saat `INVESTIGATING` selesai, agen otomatis menandai eskalasi (`TOOL_FAILURE` bila ada *read tool* gagal/timeout, `AI_LOW_CONFIDENCE` bila `confidence < AI_LOW_CONFIDENCE_THRESHOLD` default `70`, atau `SLA_BREACH` bila tenggat SLA terlewati), mencatatnya ke `audit_logs`, dan mengirim peringatan email ke `TECH_LEAD_ALERT_EMAIL`.

---

## 8. Skenario Demo Utama (`TR-0814-CHK`)

Skenario utama menyelaraskan backend dengan narasi di landing page TRIASE:
1. **Pemicu:** Insiden `TR-0814-CHK` muncul sebagai lonjakan **HTTP 500** dengan **42 request gagal** pada `checkout-api` (`/api/checkout`, kritikalitas `P0` dari *Service Impact Registry*), mengarah ke `Pool.acquire()` timeout di `checkout.ts:184`.
2. **Propagasi & Korelasi Deploy:** Deploy/commit terbaru (`dpl_771`) menaikkan worker concurrency **3×** pada `payments-worker` (`/workers/payments`), sementara `poolLimit` pada `db-primary` (`P0`, `pg://primary`) masih `12`, sehingga koneksi database habis dan antrean transaksi di `checkout-api` gagal.
3. **Investigasi Otonom:** Agen AI menjalankan *read tools* (termasuk menemukan runbook historis tentang *connection pool exhaustion* pasca kenaikan concurrency worker), lalu menghasilkan `rootCause`, `confidence`, serta usulan perbaikan (`proposedPatch`), mitigasi sementara, diff commit, dan runbook terkait. Hasil bergantung pada bukti aktual.
4. **Gerbang HITL:** Insiden berhenti pada `WAITING_APPROVAL` dengan draf GitHub Issue, draf *Status Page*, draf email klien, serta draf PR/regression test bila snapshot tersedia.
5. **Eksekusi Terkendali & Resolusi:** `TECH_LEAD` meninjau bukti, memilih aksi, serta dapat menyunting draf *Status Page* dan email klien sebelum menekan **Approve & Execute** (dieksekusi secara idempoten dengan seluruh jejak tercatat di `audit_logs`). Setelah tindakan remediasi, jalankan recovery check dan periksa PR. Tech Lead melakukan Resolve dengan verifikasi lulus atau konfirmasi eksplisit bila belum lengkap; postmortem tersimpan dan dapat diarsipkan ke `runbooks`. Probe GET /health tidak membuktikan patch telah di-deploy secara otomatis.
