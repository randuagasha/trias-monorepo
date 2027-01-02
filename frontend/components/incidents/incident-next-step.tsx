import { ArrowDown, AlertTriangle } from "lucide-react";
import { recoveryReadiness } from "../../../backend/src/lib/recovery-readiness";
import type { UserRole } from "@/lib/auth";
import { draftTarget } from "./draft-review";
import type { IncidentDetail } from "./types";

function nextStep(incident: IncidentDetail, role: UserRole) {
  const lead = role === "TECH_LEAD";
  const timeline = "#case-timeline-title";
  const decision = "#case-decision-title";

  switch (incident.status) {
    case "INVESTIGATING": {
      const pending = incident.agentSteps.some(
        (s) => s.toolName === "external_coding_agent" && s.status === "RUNNING",
      );
      return pending
        ? { text: "Menunggu hasil dari agen eksternal.", label: "Buka tugas agen", href: timeline }
        : { text: "Agen sedang cek bukti.", label: "Pantau investigasi", href: timeline };
    }
    case "WAITING_APPROVAL": {
      const approval = incident.approvalRequests.find((item) => item.status === "PENDING");
      if (!approval) return { text: "Draf belum tersedia.", label: "Lihat kronologi", href: timeline };
      const target = approval.prDraft?.targetFilePath;
      const warning = Boolean(target && draftTarget(incident, target).mismatch);
      const text = lead ? "Cek usulan tindakan sebelum menyetujuinya." : "Menunggu persetujuan Tech Lead.";
      return { text, label: lead ? "Tinjau draf" : "Lihat draf", href: decision, warning };
    }
    case "EXECUTING":
      return { text: "Tindakan yang disetujui sedang dijalankan.", label: "Lihat perkembangan", href: incident.approvalRequests.length ? decision : timeline };
    case "MITIGATED": {
      const approval = incident.approvalRequests.find((item) => item.status === "EXECUTED");
      const readiness = recoveryReadiness(incident.recoveryCheck, approval, incident.stackTrace);
      if (readiness === "Ready to Resolve") {
        return lead
          ? { text: "Pemulihan terverifikasi. Insiden siap ditutup.", label: "Tinjau penutupan", href: "#resolve-heading" }
          : { text: "Menunggu penutupan oleh Tech Lead.", label: "Lihat hasil verifikasi", href: "#recovery-heading" };
      }
      const text = readiness === "Waiting for Merge"
        ? "PR belum di-merge. Periksa pemulihan lagi setelah merge."
        : "Cek apakah layanan sudah pulih sebelum menutup insiden.";
      return { text, label: "Periksa pemulihan", href: "#recovery-heading" };
    }
    case "RESOLVED":
      return incident.postmortem
        ? { text: "Insiden selesai. Tinjau langkah pencegahan.", label: "Baca laporan insiden", href: "#postmortem-heading" }
        : { text: "Insiden selesai.", label: "Lihat ringkasan", href: "#incident-overview" };
    default:
      return null;
  }
}

export function IncidentNextStep({ incident, role, setControls }: {
  incident: IncidentDetail;
  role: UserRole;
  setControls: (node: HTMLDivElement | null) => void;
}) {
  const step = nextStep(incident, role);
  const prompt = incident.status === "REJECTED"
    ? "Tinjau alasan penolakan sebelum investigasi ulang."
    : "Jalankan investigasi untuk mencari penyebab dan saran perbaikan.";

  return (
    <section className="case-next" aria-label="Langkah berikutnya">
      <div aria-live="polite">
        <strong>{incident.status === "RESOLVED" ? "Hasil akhir" : "Langkah berikutnya"}</strong>
        <p>{step?.text ?? prompt}</p>
        {!step && !incident.hasManagedIntegrations && (
          <p>Anda bisa memperbarui status publik. Webhook tidak menghubungkan GitHub. Draft PR, email pelanggan, dan pemeriksaan otomatis belum tersedia di proyek ini.</p>
        )}
        {step?.warning && (
          <span><AlertTriangle size={15} aria-hidden="true" /> File di draf berbeda dari yang ada di stack trace.</span>
        )}
      </div>
      {step ? (
        <a href={step.href} className="case-button case-button-primary">
          {step.label} <ArrowDown size={16} aria-hidden="true" />
        </a>
      ) : (
        <div ref={setControls} className="case-start" />
      )}
    </section>
  );
}
