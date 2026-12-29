import { useEffect, useRef, useState } from "react";
import type { TraceError } from "./draft-code-preview";
import { DraftDiff } from "./draft-diff";
import type { ApprovalPrDraft } from "./types";

interface DraftPrEditorProps {
  approvalId: string;
  draft: ApprovalPrDraft;
  traceError: TraceError | null;
  readOnly: boolean;
  onChange: (draft: ApprovalPrDraft) => void;
}

export function DraftPrEditor({ approvalId, draft, traceError, readOnly, onChange }: DraftPrEditorProps) {
  const preview = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const node = preview.current;
    if (!node) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      setVisible(true);
      observer.disconnect();
    }, { rootMargin: "120px" });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const fieldStyle =
    "block w-full min-w-0 resize-y border border-[var(--rule-strong)] bg-[var(--paper)] p-2 font-mono text-[13px]";

  return (
    <div className="draft-review">
      <h4>{draft.title || "Draf tanpa judul"}</h4>
      <div ref={preview} className="min-w-0">
        {visible ? (
          <DraftDiff approvalId={approvalId} draft={draft} traceError={traceError} />
        ) : (
          <p className="py-3" role="status">Menyiapkan pratinjau kode…</p>
        )}
      </div>
      <details>
        <summary>{readOnly ? "Teks lengkap tes regresi" : "Edit tes regresi"} <code>{draft.testFilePath}</code></summary>
        <textarea
          aria-label="Isi tes regresi"
          value={draft.testFileContent}
          maxLength={20 * 1024}
          readOnly={readOnly}
          rows={9}
          spellCheck={false}
          onChange={(event) => onChange({ ...draft, testFileContent: event.target.value })}
          className={fieldStyle}
        />
      </details>
      <details>
        <summary>{readOnly ? "Kode lengkap" : "Edit kode lengkap"} <code>{draft.targetFilePath}</code></summary>
        <textarea
          aria-label="Isi file target"
          value={draft.updatedFileContent}
          maxLength={40 * 1024}
          readOnly={readOnly}
          rows={10}
          spellCheck={false}
          onChange={(event) => onChange({ ...draft, updatedFileContent: event.target.value })}
          className={fieldStyle}
        />
      </details>
      <details>
        <summary>Judul dan deskripsi PR</summary>
        <label>
          Judul PR
          <input
            type="text"
            value={draft.title}
            maxLength={240}
            readOnly={readOnly}
            onChange={(event) => onChange({ ...draft, title: event.target.value })}
            className={fieldStyle}
          />
        </label>
        <label>
          Deskripsi PR
          <textarea
            value={draft.body}
            rows={5}
            maxLength={10_000}
            readOnly={readOnly}
            onChange={(event) => onChange({ ...draft, body: event.target.value })}
            className={fieldStyle}
          />
        </label>
      </details>
    </div>
  );
}
