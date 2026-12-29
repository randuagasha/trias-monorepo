import { useEffect, useMemo, useRef, useState } from "react";
import { EditorState, type Text } from "@codemirror/state";
import { EditorView, lineNumbers } from "@codemirror/view";
import { defaultHighlightStyle, syntaxHighlighting } from "@codemirror/language";
import { javascript } from "@codemirror/lang-javascript";
import { lintGutter, setDiagnostics } from "@codemirror/lint";
import { getChunks, getOriginalDoc, unifiedMergeView } from "@codemirror/merge";
import { CircleAlert } from "lucide-react";
import { CodePreviewFrame } from "./code-preview-frame";
import type { ApprovalPrDraft } from "./types";

export interface TraceError {
  line: number;
  message: string;
}

type Mode = "changes" | "source" | "test";

const labels = {
  changes: "Perubahan",
  source: "File asli",
  test: "Tes regresi",
};

function lineCount(doc: Text, start: number, end: number) {
  if (start === end) return 0;
  return doc.lineAt(end - 1).number - doc.lineAt(start).number + 1;
}

function changeSummary(state: EditorState) {
  const original = getOriginalDoc(state);
  let added = 0;
  let removed = 0;
  for (const chunk of getChunks(state)?.chunks ?? []) {
    removed += lineCount(original, chunk.fromA, chunk.toA);
    added += lineCount(state.doc, chunk.fromB, chunk.toB);
  }
  return added || removed ? `+${added} −${removed}` : "Tidak ada perubahan";
}

interface PreviewProps {
  base: { content: string; sha: string };
  draft: ApprovalPrDraft;
  traceError: TraceError | null;
}

export default function DraftCodePreview({ base, draft, traceError }: PreviewProps) {
  const host = useRef<HTMLDivElement>(null);
  const [wrap, setWrap] = useState(true);
  const [mode, setMode] = useState<Mode>("changes");
  const file = mode === "test" ? draft.testFilePath : draft.targetFilePath;
  const content = { changes: draft.updatedFileContent, source: base.content, test: draft.testFileContent }[mode];
  const line = traceError?.line;
  const message = traceError?.message;
  const state = useMemo(() => EditorState.create({
    doc: content,
    extensions: [
      EditorState.readOnly.of(true),
      EditorView.editable.of(false),
      EditorView.contentAttributes.of({ tabindex: "0", "aria-label": labels[mode] }),
      wrap ? EditorView.lineWrapping : [],
      lineNumbers(),
      syntaxHighlighting(defaultHighlightStyle),
      /\.[cm]?[jt]sx?$/.test(file) ? javascript({
        typescript: /\.[cm]?tsx?$/.test(file),
        jsx: file.endsWith("x"),
      }) : [],
      mode === "source" && line ? lintGutter() : [],
      mode === "changes" ? unifiedMergeView({
        original: base.content,
        mergeControls: false,
        collapseUnchanged: { margin: 3, minSize: 6 },
      }) : [],
    ],
  }), [base.content, content, file, line, mode, wrap]);

  useEffect(() => {
    if (!host.current) return;
    const view = new EditorView({ parent: host.current, state });
    // Stack trace coordinates belong to the original file, never to shifted draft lines.
    if (mode === "source" && line && line <= state.doc.lines && message) {
      const location = state.doc.line(line);
      view.dispatch(
        setDiagnostics(state, [{
          from: location.from + Math.max(0, location.text.search(/\S/)),
          to: location.to,
          severity: "error",
          source: "Stack trace",
          message,
        }]),
        { effects: EditorView.scrollIntoView(location.from, { y: "center" }) },
      );
    }
    return () => view.destroy();
  }, [state, line, message, mode]);

  return (
    <section className="draft-diff" aria-label="Pratinjau kode">
      <div className="draft-diff-heading">
        <code>{file}</code>
        {mode === "changes" && <strong>{changeSummary(state)}</strong>}
        {mode === "source" && <code>{base.sha.slice(0, 7)}</code>}
      </div>
      <div role="group" aria-label="Tampilan kode" className="draft-views">
        {(["changes", "source", "test"] as const).map((key) => (
          <button type="button" key={key} aria-pressed={mode === key} onClick={() => setMode(key)}>
            {labels[key]}
          </button>
        ))}
      </div>
      {traceError && mode !== "test" && (
        <button
          type="button"
          className="draft-location"
          disabled={mode === "source"}
          onClick={() => setMode("source")}
        >
          <CircleAlert size={16} aria-hidden="true" />
          <span>
            <strong>Stack trace · Baris {traceError.line}</strong>
            {mode === "changes" && " · Lihat di file asli"}
            {mode === "source" && line && line > state.doc.lines && " · Baris tidak tersedia di versi ini"}
            <code>{traceError.message}</code>
          </span>
        </button>
      )}
      <CodePreviewFrame wrap={wrap} onWrapChange={setWrap}>
        <div ref={host} className="draft-code" />
      </CodePreviewFrame>
    </section>
  );
}
