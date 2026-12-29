"use client";

import { Maximize2, Minimize2, WrapText } from "lucide-react";
import { useState, type ReactNode } from "react";

interface CodePreviewFrameProps {
  children: ReactNode;
  wrap: boolean;
  onWrapChange: (wrap: boolean) => void;
}

export function CodePreviewFrame({ children, wrap, onWrapChange }: CodePreviewFrameProps) {
  const [expanded, setExpanded] = useState(false);
  const SizeIcon = expanded ? Minimize2 : Maximize2;

  return (
    <div className="code-preview-frame" data-expanded={expanded} data-wrap={wrap}>
      <div className="code-preview-controls" role="group" aria-label="Pengaturan pratinjau">
        <button type="button" aria-pressed={wrap} onClick={() => onWrapChange(!wrap)}>
          <WrapText size={16} aria-hidden="true" />
          Bungkus baris
        </button>
        <button type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
          <SizeIcon size={16} aria-hidden="true" />
          {expanded ? "Perkecil" : "Perluas"}
        </button>
      </div>
      {children}
    </div>
  );
}
