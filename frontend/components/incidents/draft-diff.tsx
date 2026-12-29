import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { api } from "@/lib/api-client";
import { extractApiError, getAuthHeaders } from "@/lib/auth";
import type { ApprovalPrDraft } from "./types";
import type { TraceError } from "./draft-code-preview";

const DraftCodePreview = dynamic(() => import("./draft-code-preview"), {
  ssr: false,
  loading: () => <p role="status">Memuat editor kode…</p>,
});

type Snapshot = { sha: string; content: string };

export function DraftDiff({ approvalId, draft, traceError }: {
  approvalId: string;
  draft: ApprovalPrDraft;
  traceError: TraceError | null;
}) {
  const [base, setBase] = useState<Snapshot | null>(null);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await api.api.approvals({ id: approvalId })["draft-base"].get({
          headers: getAuthHeaders(), fetch: { signal: controller.signal },
        });
        if (controller.signal.aborted) return;
        if (response.error || !response.data?.base) {
          setError(extractApiError(response.error, "File asli tidak tersedia."));
          return;
        }
        setBase(response.data.base);
      } catch {
        if (!controller.signal.aborted) setError("Tidak dapat terhubung ke server.");
      }
    }
    void load();
    return () => controller.abort();
  }, [approvalId, retry]);

  if (error) {
    return (
      <div role="alert" className="draft-diff-error">
        <p>Perbandingan kode tidak tersedia. {error}</p>
        <button type="button" className="case-button" onClick={() => { setError(""); setRetry((n) => n + 1); }}>
          Coba lagi
        </button>
      </div>
    );
  }
  if (!base) return <p role="status">Memuat versi asli dari GitHub…</p>;
  return <DraftCodePreview base={base} draft={draft} traceError={traceError} />;
}
