# Alur Modul Triase

Gunakan satu baris untuk setiap alur baru dan perbarui saat kontrak API atau skema berubah.

| Modul | Input | Endpoint atau fungsi | Tabel DB | Output |
| --- | --- | --- | --- | --- |
| Health check | Permintaan HTTP GET | `GET /api/health` → `db.execute(...)` | Tanpa tabel, query `select 1` | `200` ok atau `503` unavailable |
| Seed | `DATABASE_URL` dan perintah `db:seed` | `backend/src/db/seed.ts` | `health_checks` | Satu baris sintetis dengan ID tetap |
| Insiden | — | — | — | — |
| Persetujuan | — | — | — | — |
| Registri layanan | — | — | — | — |
| Status | — | — | — | — |
| Runbook | — | — | — | — |
