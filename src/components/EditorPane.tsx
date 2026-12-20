import { useEffect, useRef, useState } from "react";
import type { EditorView } from "@codemirror/view";
import type { EditorManager } from "../editor/EditorManager";
import type { EditorTab } from "../types";

interface Props {
  manager: EditorManager;
  tab: EditorTab;
  minimapEnabled: boolean;
  onChange: (id: string, content: string) => void;
  onCursor: (line: number, column: number) => void;
}

function MiniMap({ content, view }: { content: string; view: EditorView | null }) {
  const allLines = content.split("\n");
  const stride = Math.max(1, Math.ceil(allLines.length / 160));
  const lines = allLines.flatMap((line, index) =>
    index % stride === 0 ? [{ line, sourceLine: index + 1 }] : [],
  );
  return (
    <div className="minimap" aria-label="Document minimap">
      {lines.map(({ line, sourceLine }) => (
        <button
          aria-label={`Go to line ${sourceLine}`}
          className="minimap-line"
          key={sourceLine}
          onClick={() => {
            if (!view) return;
            const target = Math.min(sourceLine, view.state.doc.lines);
            const position = view.state.doc.line(target).from;
            view.dispatch({ selection: { anchor: position }, scrollIntoView: true });
            view.focus();
          }}
          style={{ width: `${Math.min(100, Math.max(8, line.trim().length * 1.8))}%` }}
          type="button"
        />
      ))}
    </div>
  );
}

export function EditorPane({ manager, tab, minimapEnabled, onChange, onCursor }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<EditorView | null>(null);

  useEffect(() => {
    if (!host.current) return;
    const mounted = manager.mount(tab, host.current, onChange, onCursor);
    setView(mounted);
    return () => mounted.dom.remove();
  }, [manager, onChange, onCursor, tab.id]);

  return (
    <div className="editor-surface">
      <div className="editor-host" ref={host} />
      {minimapEnabled && <MiniMap content={tab.content} view={view} />}
    </div>
  );
}
