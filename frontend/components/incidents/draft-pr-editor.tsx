import type { ApprovalPrDraft } from "./types";

const codeFields = [
  { content: "updatedFileContent", path: "targetFilePath", label: "Target File" },
  { content: "testFileContent", path: "testFilePath", label: "Regression Test" },
] as const;

interface DraftPrEditorProps {
  draft: ApprovalPrDraft;
  readOnly: boolean;
  onChange: (draft: ApprovalPrDraft) => void;
}

export function DraftPrEditor({ draft, readOnly, onChange }: DraftPrEditorProps) {
  const fieldStyle =
    "block w-full min-w-0 max-w-full border border-[var(--color-charcoal)] bg-[var(--color-paper)] p-2 font-mono text-xs";
  const labelStyle = "mb-1 block font-mono text-[10px] font-bold";

  return (
    <div className="min-w-0 space-y-3">
      <label className="block min-w-0">
        <span className={labelStyle}>PR Title</span>
        <input
          type="text"
          value={draft.title}
          maxLength={240}
          readOnly={readOnly}
          onChange={(event) => onChange({ ...draft, title: event.target.value })}
          className={fieldStyle}
        />
      </label>
      <label className="block min-w-0">
        <span className={labelStyle}>PR Description</span>
        <textarea
          value={draft.body}
          rows={4}
          maxLength={10_000}
          readOnly={readOnly}
          onChange={(event) => onChange({ ...draft, body: event.target.value })}
          className={`${fieldStyle} resize-y`}
        />
      </label>
      {codeFields.map(({ content, path, label }) => (
        <label key={content} className="block min-w-0">
          <span className={labelStyle}>{label}</span>
          <code className="mb-2 inline-block max-w-full wrap-anywhere border border-[var(--color-charcoal)] bg-[var(--color-sage)] px-1.5 py-0.5 text-xs">
            {draft[path]}
          </code>
          <textarea
            aria-label={`${label} contents`}
            value={draft[content]}
            readOnly={readOnly}
            rows={8}
            wrap="off"
            spellCheck={false}
            onChange={(event) => onChange({ ...draft, [content]: event.target.value })}
            className={`${fieldStyle} overflow-x-auto resize-y whitespace-pre`}
          />
        </label>
      ))}
    </div>
  );
}
