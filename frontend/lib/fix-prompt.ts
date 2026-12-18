import type { IncidentDetail } from "@/components/incidents/types";

export function buildCodingAgentFixPrompt(incident: IncidentDetail): string {
  const serviceLine = incident.service
    ? `${incident.service.name} (\`${incident.service.slug}\`, endpoint \`${incident.service.endpointPath}\`)`
    : "Belum terpetakan di Service Impact Registry";

  const completedSteps = incident.agentSteps
    .filter((step) => step.status === "COMPLETE" || step.status === "REVIEW")
    .slice()
    .sort((a, b) => a.stepOrder - b.stepOrder);

  const sections: string[] = [
    `# Permintaan Perbaikan Insiden ${incident.code} (${incident.severity})`,
    "",
    "Tolong bantu perbaiki insiden produksi berikut berdasarkan hasil investigasi forensik TRIASE.",
    "",
    "## Konteks Insiden",
    `- **Kode Insiden:** \`${incident.code}\``,
    `- **Severity:** \`${incident.severity}\``,
    `- **Judul:** ${incident.title}`,
    `- **Layanan Terdampak:** ${serviceLine}`,
    `- **Jumlah Request Terdampak:** ${incident.affectedRequests}`,
    "",
    "## Bukti Forensik",
    `- **Commit Terkorelasi:** ${incident.commitSha ? `\`${incident.commitSha}\`` : "Tidak teridentifikasi"}`,
    `- **Tingkat Keyakinan Diagnosis AI:** ${incident.confidence !== null ? `${incident.confidence}%` : "Tidak tersedia"}`,
    `- **Akar Masalah (Root Cause):** ${incident.rootCause?.trim() || "Belum tersedia"}`,
  ];

  if (incident.stackTrace?.trim()) {
    sections.push(
      "",
      "### Stack Trace",
      "```text",
      incident.stackTrace.trim(),
      "```",
    );
  }

  if (completedSteps.length > 0) {
    sections.push("", "### Ringkasan Temuan Agent Steps");
    for (const step of completedSteps) {
      sections.push(
        `${step.stepOrder}. **\`${step.toolName}\`** (${step.status}): ${step.outputSummary}`,
      );
    }
  }

  sections.push(
    "",
    "## Rencana Perbaikan yang Diusulkan",
    incident.proposedPatch?.trim() ||
      "Belum ada usulan patch spesifik; lakukan analisis kode berdasarkan bukti forensik di atas.",
    "",
    "## Instruksi Kerja Ketat untuk Coding Agent",
    "1. Inspeksi file sumber yang relevan sebelum mengubah kode.",
    "2. Terapkan perbaikan minimal yang tepat sasaran tanpa merusak kontrak API/fitur lain.",
    "3. Jalankan unit test dan typecheck yang relevan untuk memastikan bug teratasi.",
    "4. Tampilkan ringkasan diff dan hasil verifikasi sebelum melakukan commit.",
  );

  return sections.join("\n");
}
