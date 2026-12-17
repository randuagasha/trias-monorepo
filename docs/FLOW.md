# Alur Modul Triase

Gunakan satu baris untuk setiap alur baru dan perbarui saat kontrak API atau skema berubah.

| Modul | Input | Endpoint atau fungsi | Tabel DB | Output |
| --- | --- | --- | --- | --- |
| Health check | Permintaan HTTP GET | `GET /api/health` → `db.execute(...)` | Tanpa tabel, query `select 1` | `200` ok atau `503` unavailable |
| Seed & Reset Demo | `DATABASE_URL` + `bun run db:seed` atau `POST /api/demo/reset` (`TECH_LEAD` / `x-demo-reset-secret`) | `backend/src/db/seed.ts` → `resetAndSeedDemoData()` | `health_checks`, `users`, `services`, `incidents`, `agent_steps`, `approval_requests`, `status_updates`, `runbooks`, `audit_logs` | Data sintetis awal (2 user demo, 5 layanan, 2 insiden `RESOLVED`, 2 runbook, 1 status update, 2 audit log) |
| Auth Login | Body `{ email, password }` | `POST /api/auth/login` → `loginWithPassword()` | `users`, `sessions` | `200` `{ token, user }` atau `401` |
| Auth Demo Login | Body `{ role: "TECH_LEAD" \| "DEVELOPER" }` | `POST /api/auth/demo-login` → `loginWithDemoRole()` | `users`, `sessions` | `200` `{ token, user }` atau `404` |
| Auth Me | Header `Authorization: Bearer <token>` | `GET /api/auth/me` → `requireSession()` | `sessions`, `users` | `200` `{ user }` atau `401` |
| Auth Logout | Header `Authorization: Bearer <token>` | `POST /api/auth/logout` → `revokeSessionByToken()` | `sessions` | `200` konfirmasi logout atau `401` |
| Insiden (Daftar) | Bearer token + query opsional `?status=&severity=` | `GET /api/incidents` → `listIncidents()` | `incidents`, `services` | `200` `{ items }` terurut terbaru |
| Insiden (Detail) | Bearer token + param `:id` (UUID) | `GET /api/incidents/:id` → `getIncidentDetail()` | `incidents`, `services`, `agent_steps`, `approval_requests` | `200` `{ item }` lengkap atau `400`/`404` |
| Persetujuan | *(Tahap berikutnya)* | `/api/approvals/*` | `approval_requests`, `incidents`, `audit_logs` | — |
| Registri Layanan (Baca) | Bearer token | `GET /api/services` → `listServices()` | `services` | `200` `{ items }` terurut kritikalitas |
| Registri Layanan (Tambah) | Bearer token (`TECH_LEAD`) + body layanan | `POST /api/services` → `createService()` | `services`, `audit_logs` | `201` `{ item }` atau `403`/`409` |
| Registri Layanan (Ubah) | Bearer token (`TECH_LEAD`) + param `:id` + body parsial | `PATCH /api/services/:id` → `updateService()` | `services`, `audit_logs` | `200` `{ item }` atau `400`/`403`/`404` |
| Status Publik | Permintaan HTTP GET (tanpa login) | `GET /api/status` → `getPublicStatusSummary()` | `services`, `status_updates` | `200` `{ overallStatus, updatedAt, services, updates }` |
| Runbook | Bearer token + query opsional `?q=` | `GET /api/runbooks` → `listRunbooks()` | `runbooks`, `services`, `incidents` | `200` `{ items }` terfilter kata kunci |
| Audit Logs | Bearer token + query opsional `?incidentId=` | `GET /api/audit-logs` → `listAuditLogs()` | `audit_logs`, `users`, `incidents` | `200` `{ items }` terurut terbaru |
