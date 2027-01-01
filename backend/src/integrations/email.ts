import { demoMode } from "../lib/mode";
import { createTransport } from "nodemailer";
import type { EscalationSource, IncidentSeverity } from "../types/incident";

interface SmtpConfig {
  host: string;
  port: number;
  security: "tls" | "starttls" | "none";
  from: string;
  auth?: { user: string; pass: string };
}

export interface SentEmailResult {
  emailId: string;
  recipient: string;
}

function readSmtpConfig(): SmtpConfig | null {
  const host = process.env.SMTP_HOST?.trim();
  const from = process.env.SMTP_FROM_EMAIL?.trim();
  const port = Number(process.env.SMTP_PORT?.trim() || "587");
  if (!host || !from || !Number.isInteger(port) || port < 1 || port > 65535) return null;

  const security = process.env.SMTP_SECURITY?.trim() || (port === 465 ? "tls" : "starttls");
  if (security !== "tls" && security !== "starttls" && security !== "none") return null;

  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS;
  if (Boolean(user) !== Boolean(pass)) return null;

  if (security === "none") {
    const loopback = ["localhost", "127.0.0.1", "::1"].includes(host);
    if (!loopback || user || process.env.VERCEL === "1" || process.env.NODE_ENV === "production") return null;
  }

  return { host, port, security, from, auth: user && pass ? { user, pass } : undefined };
}

export function isEmailConfigured(): boolean {
  return readSmtpConfig() !== null;
}

export function getDefaultClientEmail(): string {
  return process.env.DEFAULT_CLIENT_EMAIL?.trim() || (demoMode ? "client.demo@triase.demo" : "");
}

export function getTechLeadAlertEmail(): string {
  return process.env.TECH_LEAD_ALERT_EMAIL?.trim() || (demoMode ? getDefaultClientEmail() : "");
}

export async function sendClientNotificationEmail(input: {
  to: string;
  subject: string;
  body: string;
}): Promise<SentEmailResult> {
  const recipient = input.to.trim();
  if (!recipient) throw new Error("Alamat email penerima tidak boleh kosong.");

  const config = readSmtpConfig();
  if (!config) throw new Error("Pengiriman SMTP belum dikonfigurasi.");

  const transporter = createTransport({
    host: config.host,
    port: config.port,
    auth: config.auth,
    secure: config.security === "tls",
    requireTLS: config.security === "starttls",
    ignoreTLS: config.security === "none",
    tls: { minVersion: "TLSv1.2" },
    connectionTimeout: 5000,
    greetingTimeout: 5000,
    socketTimeout: 10000,
  });

  try {
    const result = await transporter.sendMail({
      from: config.from,
      to: recipient,
      subject: input.subject.trim(),
      text: input.body.trim(),
    });
    if (result.accepted.length === 0) throw new Error("Penerima ditolak.");
    return { emailId: result.messageId, recipient };
  } catch {
    throw new Error("Pengiriman email melalui SMTP gagal. Periksa koneksi dan konfigurasi pengirim.");
  }
}

export async function sendEscalationAlertEmail(input: {
  incidentCode: string;
  severity: IncidentSeverity;
  title: string;
  source: EscalationSource;
  reason: string;
  recipient?: string;
}): Promise<SentEmailResult> {
  const to = input.recipient?.trim() || getTechLeadAlertEmail();
  const subject = `[ESKALASI ${input.severity}] ${input.incidentCode} — ${input.title}`;
  const body = [
    `Peringatan Eskalasi Insiden TRIASE`,
    ``,
    `Kode Insiden : ${input.incidentCode}`,
    `Tingkat      : ${input.severity}`,
    `Judul        : ${input.title}`,
    `Sumber       : ${input.source}`,
    `Alasan       : ${input.reason.trim()}`,
    ``,
    `Mohon segera tinjau bukti forensik dan lakukan verifikasi manual pada Investigation Workspace TRIASE.`,
  ].join("\n");

  return sendClientNotificationEmail({ to, subject, body });
}
