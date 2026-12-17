# Triase

Incident Triage & Release Guard AI Agent untuk Tech League 2026, kategori Software Development.

## Key Features

- Landing page Next.js dari repositori frontend asal.
- Kontrak API bertipe dengan Eden Treaty dan endpoint `GET /api/health` untuk memeriksa koneksi PostgreSQL.
- Kerangka modul insiden, persetujuan, registri layanan, status, dan runbook. Investigasi AI serta eksekusi dengan persetujuan Tech Lead dirancang untuk tahap berikutnya.

## Tech Stack

| Area | Teknologi |
| --- | --- |
| Monorepo | Bun Workspaces |
| Frontend | Next.js App Router, React, Tailwind CSS, Eden Treaty |
| Backend | ElysiaJS, CORS, Drizzle ORM, postgres-js |
| Infrastruktur | PostgreSQL di Aiven, Vercel di `sin1` dengan runtime Node.js untuk backend |

## System Prerequisites

- Git dan Bun 1.4.5.
- Node.js 24 untuk menyelaraskan pengujian lokal dengan runtime target.
- PostgreSQL yang mendukung TLS, misalnya instance Aiven, untuk menjalankan pemeriksaan database dan perintah Drizzle.

## Environment Variables

Salin `.env.example` di setiap workspace menjadi `.env.local`. Nilai `DATABASE_URL` sebaiknya menyertakan `sslmode=require` agar perintah Drizzle CLI juga menggunakan TLS.

| Workspace | Variabel | Fungsi |
| --- | --- | --- |
| Frontend | `NEXT_PUBLIC_API_URL` | URL asal backend. Default `http://localhost:4000`. |
| Backend | `PORT` | Port Bun lokal. Default `4000`. |
| Backend | `DATABASE_URL` | URL PostgreSQL. Dibutuhkan untuk health check, perubahan skema, dan seed. |
| Backend | `FRONTEND_URL` | Origin frontend yang diizinkan CORS. Gunakan origin tanpa garis miring penutup. `http://localhost:3000` selalu diizinkan. |
| Backend | `AI_BASE_URL`, `AI_API_KEY`, `AI_MODEL`, `AI_FALLBACK_MODEL` | Disiapkan untuk konfigurasi AI. |
| Backend | `GITHUB_TOKEN`, `GITHUB_SANDBOX_OWNER`, `GITHUB_SANDBOX_REPO` | Disiapkan untuk integrasi repo sandbox. |
| Backend | `RESEND_API_KEY` | Disiapkan untuk integrasi email. |
| Backend | `DEMO_RESET_SECRET`, `RATE_LIMIT_MAX_PER_MIN` | Disiapkan untuk reset data demo dan batas permintaan. |

## Getting Started

Dari root monorepo di PowerShell:

```powershell
bun install
Copy-Item frontend/.env.example frontend/.env.local
Copy-Item backend/.env.example backend/.env.local
```

Isi `DATABASE_URL` di `backend/.env.local`, lalu jalankan `bun run dev:be` dan `bun run dev:fe` di terminal terpisah. Gunakan `bun run typecheck:be` dan `bun run typecheck:fe` untuk verifikasi TypeScript.

Untuk menyiapkan tabel di database pengembangan, jalankan `bun run db:push` setelah memeriksa bahwa `DATABASE_URL` menunjuk ke database yang tepat. Perintah `bun run --cwd backend db:seed` menambahkan satu baris verifikasi sintetis dan dapat dijalankan ulang.

Di Vercel, gunakan dua proyek dari repo yang sama dengan Root Directory `frontend` dan `backend`. Aktifkan akses ke source di luar Root Directory untuk workspace bersama, pilih Node.js 24 untuk backend, dan isi variabel lingkungan masing-masing. [Panduan monorepo Vercel](https://vercel.com/docs/monorepos/monorepo-faq) dan [panduan Elysia di Vercel](https://vercel.com/docs/frameworks/backend/elysia).

## Usage Example

```powershell
Invoke-RestMethod http://localhost:4000/api/health
```

Respons `200` berisi `{"status":"ok"}` setelah query PostgreSQL berhasil. Respons `503` berisi `{"status":"unavailable"}` jika koneksi gagal atau URL database belum diatur. Frontend dapat memanggil endpoint lewat `api.api.health.get()` dari `frontend/lib/api-client.ts`.

## Demo Credentials

Akun demo Tech Lead dan Developer akan didokumentasikan saat fitur login tersedia.

## License & Acknowledgments

Lisensi proyek akan ditetapkan oleh tim. Daftar lisensi paket ada di [docs/DEPENDENCIES.md](docs/DEPENDENCIES.md). Frontend diimpor dari [triase-insiden-dev-fe](https://github.com/randuagasha/triase-insiden-dev-fe).
