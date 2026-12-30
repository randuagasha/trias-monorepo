import { demoMode } from "../lib/mode";
import { Resend } from "resend";
import type { EscalationSource, IncidentSeverity } from "../types/incident";

const EMAIL_TIMEOUT_MS = 10_000;
const DEFAULT_FROM_EMAIL = "TRIASE Alerts <onboarding@resend.dev>";

export interface EmailConfig {
  apiKey: string;
  fromEmail: string;
}

export interface SentEmailResult {
  emailId: string;
  recipient: string;
}

function getEmailConfig(): EmailConfig {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      "RESEND_API_KEY belum diatur. Konfigurasikan kredensial Resend untuk mengirim email klien.",
    );
  }

  const fromEmail = process.env.RESEND_FROM_EMAIL?.trim() || DEFAULT_FROM_EMAIL;
  return { apiKey, fromEmail };
}

export function getDefaultClientEmail(): string {
  return process.env.DEFAULT_CLIENT_EMAIL?.trim() || (demoMode ? "client.demo@triase.demo" : "");
}

export function getTechLeadAlertEmail(): string {
  return process.env.TECH_LEAD_ALERT_EMAIL?.trim() || (demoMode ? getDefaultClientEmail() : "");
}

async function withTimeout<T>(promise: Promise<T>, timeoutMs: number, message: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(message)), timeoutMs);
  });

  try {
    return await Promise.race([promise, timeoutPromise]);
  } finally {
    if (timer) {
      clearTimeout(timer);
    }
  }
}

export async function sendClientNotificationEmail(input: {
  to: string;
  subject: string;
  body: string;
}): Promise<SentEmailResult> {
  const recipient = input.to.trim();
  if (!recipient) {
    throw new Error("Alamat email penerima klien tidak boleh kosong.");
  }

  const config = getEmailConfig();
  const resend = new Resend(config.apiKey);

  const response = await withTimeout(
    resend.emails.send({
      from: config.fromEmail,
      to: [recipient],
      subject: input.subject.trim(),
      text: input.body.trim(),
    }),
    EMAIL_TIMEOUT_MS,
    `Pengiriman email via Resend melebihi batas waktu (${EMAIL_TIMEOUT_MS}ms).`,
  );

  if (response.error || !response.data?.id) {
    const detail = response.error?.message ?? "Respons Resend tidak menyertakan ID email.";
    throw new Error(`Gagal mengirim email notifikasi klien via Resend: ${detail}`);
  }

  return {
    emailId: response.data.id,
    recipient,
  };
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
