# Alur Modul Triase

Gunakan satu baris untuk setiap alur baru dan perbarui saat kontrak API atau skema berubah.

| Modul | Input | Endpoint atau fungsi | Tabel DB | Output |
| --- | --- | --- | --- | --- |
| Health check | Permintaan HTTP GET | `GET /api/health` → `db.execute(...)` | Tanpa tabel, query `select 1` | `200` ok atau `503` unavailable |
| Seed & Reset Demo | `DATABASE_URL` + `bun run db:seed` atau `POST /api/demo/reset` (`TECH_LEAD` / `x-demo-reset-secret`) | `backend/src/db/seed.ts` → `resetAndSeedDemoData()` | `health_checks`, `users`, `services`, `incidents`, `agent_steps`, `approval_requests`, `status_updates`, `runbooks`, `audit_logs` | Data sintetis awal (2 user demo, 5 layanan, 2 insiden `RESOLVED`, 2 runbook, 1 status update, 2 audit log) |
| Auth Register | Body `{ name, email, password }` + rate limiter | `POST /api/auth/register` → `registerWithPassword()` (role default `DEVELOPER`) | `users`, `sessions` | `201` `{ token, user }` atau `400`/`409`/`429` |
| Auth Login | Body `{ email, password }` | `POST /api/auth/login` → `loginWithPassword()` | `users`, `sessions` | `200` `{ token, user }` atau `401` |
| Auth Demo Login | Body `{ role: "TECH_LEAD" \| "DEVELOPER" }` | `POST /api/auth/demo-login` → `loginWithDemoRole()` | `users`, `sessions` | `200` `{ token, user }` atau `404` |
| Auth Me | Header `Authorization: Bearer <token>` | `GET /api/auth/me` → `requireSession()` | `sessions`, `users` | `200` `{ user }` atau `401` |
| Auth Logout | Header `Authorization: Bearer <token>` | `POST /api/auth/logout` → `revokeSessionByToken()` | `sessions` | `200` konfirmasi logout atau `401` |
| Insiden (Daftar + SLA) | Bearer token + query opsional `?status=&severity=` | `GET /api/incidents` → `listIncidents()` + `computeIncidentSla()` | `incidents`, `services` | `200` `{ items }` (insiden aktif tereskalasi diprioritaskan paling atas + properti `sla`) |
| Insiden (Detail + SLA) | Bearer token + param `:id` (UUID) | `GET /api/incidents/:id` → `getIncidentDetail()` + `computeIncidentSla()` | `incidents`, `services`, `agent_steps`, `approval_requests` | `200` `{ item }` lengkap beserta `sla` atau `400`/`404` |
| Insiden (Simulasi) | Bearer token + rate limiter + body `{ scenario? }` | `POST /api/incidents/simulate` → `createSimulatedIncident()` | `incidents`, `services`, `audit_logs` | `201` `{ item }` (`OPEN` + `sla`) atau `429` |
| Insiden (Laporan/Webhook) | Bearer token atau `x-webhook-key` + body laporan | `POST /api/incidents/report` → `createReportedIncident()` | `incidents`, `services`, `audit_logs` | `201` `{ item }` (`OPEN` + `sla`) atau `401` |
| Investigasi AI & Auto-Escalation (SSE) | Bearer token + param `:id` | `POST /api/incidents/:id/investigate` → `runIncidentInvestigation()` + `evaluateAutoEscalation()` + `sendEscalationAlertEmail()` | `incidents`, `services`, `runbooks`, `agent_steps`, `approval_requests`, `audit_logs` | Stream `text/event-stream` (`step_started`, `step_completed`, `step_failed`, `incident_escalated`, `investigation_ready`, `error`) |
| Insiden (Eskalasi Manual) | Bearer token (`DEVELOPER`/`TECH_LEAD`) + `{ reason }` | `POST /api/incidents/:id/escalate` → `escalateIncident()` (`escalated_at IS NULL` idempoten) + `sendEscalationAlertEmail()` | `incidents`, `audit_logs` | `200` `{ item, alertEmail }` atau `404`/`409` |
| Insiden (Resolve) | Bearer token (`TECH_LEAD`) + `{ saveAsRunbook?, runbookTitle? }` | `POST /api/incidents/:id/resolve` → `resolveMitigatedIncident()` | `incidents`, `services`, `status_updates`, `runbooks`, `audit_logs` | `200` `{ item, statusUpdate, runbook }` (`RESOLVED`) atau `403`/`409` |
| Persetujuan (Daftar + SLA) | Bearer token | `GET /api/approvals` → `listApprovals()` + `computeIncidentSla()` | `approval_requests`, `incidents`, `services`, `users` | `200` `{ items }` beserta info eskalasi & `sla` insiden |
| Simulasi Approval Landing | Pilihan aksi dan klik Approve, Reject, atau Replay | State lokal di `ApprovalSection` | — | Simulasi selesai atau ditolak, dengan kontrol untuk mengulang |
| Persetujuan (Approve & Execute) | Bearer token (`TECH_LEAD`) + body draf/aksi opsional | `POST /api/approvals/:id/approve` → `approveAndExecuteRequest()` (kunci atomik `PENDING→EXECUTING`, lalu eksekusi GitHub/Status/Resend di luar transaksi) | `approval_requests`, `incidents`, `status_updates`, `services`, `audit_logs` | `200` `{ item, incidentStatus, externalRefs, actionErrors }` atau `403`/`409`/`502` |
| Persetujuan (Reject) | Bearer token (`TECH_LEAD`) + `{ rejectionReason }` | `POST /api/approvals/:id/reject` → `rejectApprovalRequest()` | `approval_requests`, `incidents`, `audit_logs` | `200` `{ item, incidentStatus: "REJECTED" }` atau `403`/`409` |
| Registri Layanan (Baca) | Bearer token | `GET /api/services` → `listServices()` | `services` | `200` `{ items }` terurut kritikalitas |
| Registri Layanan (Tambah) | Bearer token (`TECH_LEAD`) + body layanan | `POST /api/services` → `createService()` | `services`, `audit_logs` | `201` `{ item }` atau `403`/`409` |
| Registri Layanan (Ubah) | Bearer token (`TECH_LEAD`) + param `:id` + body parsial | `PATCH /api/services/:id` → `updateService()` | `services`, `audit_logs` | `200` `{ item }` atau `400`/`403`/`404` |
| Status Publik (Baca) | Permintaan HTTP GET (tanpa login) | `GET /api/status` → `getPublicStatusSummary()` | `services`, `status_updates` | `200` `{ overallStatus, updatedAt, services, updates }` |
| CTA Status Publik | Sesi tersimpan opsional | `verifyStoredSession()` → `GET /api/auth/me` bila ada token | `sessions`, `users` | Open Workspace untuk sesi aktif atau Operator Sign In untuk pengguna publik |
| Status Publik (Lapor Klien) | Publik tanpa login + rate limiter + `{ reporterName, serviceSlug?, title, description }` | `POST /api/status/report` → `submitPublicStatusReport()` | `incidents`, `services`, `audit_logs` | `201` `{ status: "received", incidentCode }` atau `429` |
| Runbook | Bearer token + query opsional `?q=` | `GET /api/runbooks` → `listRunbooks()` | `runbooks`, `services`, `incidents` | `200` `{ items }` terfilter kata kunci |
| Audit Logs | Bearer token + query opsional `?incidentId=` | `GET /api/audit-logs` → `listAuditLogs()` | `audit_logs`, `users`, `incidents` | `200` `{ items }` terurut terbaru |
