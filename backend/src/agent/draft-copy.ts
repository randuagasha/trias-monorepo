const labels = new Map([
  ["DEGRADED", "layanan terganggu"],
  ["OUTAGE", "layanan tidak tersedia"],
  ["OPERATIONAL", "layanan normal"],
  ["CLIENT_REPORT", "laporan pelanggan"],
  ["WEBHOOK", "webhook"],
  ["SIMULATION", "simulasi"],
]);

export function localizeDraft(text: string) {
  return text.replace(/`{3}[^]*?`{3}|`[^`\n]*`|https?:\/\/\S+|\b[A-Z_]+\b/g,
    (token) => labels.get(token) ?? token);
}
