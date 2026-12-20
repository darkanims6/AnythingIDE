import { indentOnInput, syntaxHighlighting, defaultHighlightStyle } from "@codemirror/language";
import { defaultKeymap, history, historyKeymap, indentWithTab } from "@codemirror/commands";
import { bracketMatching, EditorState } from "@codemirror/state";
import {
  drawSelection,
  EditorView,
  highlightActiveLine,
  highlightActiveLineGutter,
  keymap,
  lineNumbers,
} from "@codemirror/view";
import { openSearchPanel, search, searchKeymap } from "@codemirror/search";
import { languageForPath } from "../lib/languages";
import type { EditorTab } from "../types";

const editorTheme = EditorView.theme({
  "&": { height: "100%", color: "#d8dbe2", backgroundColor: "#111318" },
  ".cm-content": { caretColor: "#8c9eff", fontFamily: "Consolas, 'Cascadia Code', monospace", fontSize: "13px" },
  ".cm-cursor, .cm-dropCursor": { borderLeftColor: "#a7b3ff" },
  "&.cm-focused .cm-selectionBackground, .cm-selectionBackground": { background: "#30364a" },
  ".cm-gutters": { backgroundColor: "#111318", color: "#626875", border: "none" },
  ".cm-activeLineGutter": { backgroundColor: "#1a1d24", color: "#aeb5c2" },
  ".cm-activeLine": { backgroundColor: "#15181e" },
  ".cm-scroller": { overflow: "auto", lineHeight: "1.65" },
  ".cm-search": { backgroundColor: "#191c23", color: "#e5e7eb", border: "1px solid #30343d" },
  ".cm-search input": { backgroundColor: "#111318", color: "#e5e7eb", border: "1px solid #383d48" },
});

export class EditorManager {
  private readonly views = new Map<string, EditorView>();
  private activeId: string | null = null;

  mount(
    tab: EditorTab,
    host: HTMLElement,
    onChange: (id: string, content: string) => void,
    onCursor: (line: number, column: number) => void,
  ): EditorView {
    if (this.activeId && this.activeId !== tab.id) {
      this.views.get(this.activeId)?.dom.remove();
    }

    let view = this.views.get(tab.id);
    if (!view) {
      view = new EditorView({
        state: EditorState.create({
          doc: tab.content,
          extensions: [
            lineNumbers(),
            highlightActiveLineGutter(),
            highlightActiveLine(),
            drawSelection(),
            bracketMatching(),
            indentOnInput(),
            history(),
            search(),
            languageForPath(tab.path).load(),
            syntaxHighlighting(defaultHighlightStyle, { fallback: true }),
            editorTheme,
            keymap.of([
              indentWithTab,
              ...defaultKeymap,
              ...historyKeymap,
              ...searchKeymap,
              { key: "Mod-h", run: openSearchPanel },
            ]),
            EditorView.updateListener.of((update) => {
              if (update.docChanged) onChange(tab.id, update.state.doc.toString());
              if (update.selectionSet || update.docChanged) {
                const cursor = update.state.selection.main.head;
                const line = update.state.doc.lineAt(cursor);
                onCursor(line.number, cursor - line.from + 1);
              }
            }),
          ],
        }),
      });
      this.views.set(tab.id, view);
    }

    host.replaceChildren(view.dom);
    this.activeId = tab.id;
    view.requestMeasure();
    const cursor = view.state.selection.main.head;
    const line = view.state.doc.lineAt(cursor);
    onCursor(line.number, cursor - line.from + 1);
    return view;
  }

  get(id: string) {
    return this.views.get(id) ?? null;
  }

  dispose(id: string) {
    const view = this.views.get(id);
    view?.destroy();
    this.views.delete(id);
    if (this.activeId === id) this.activeId = null;
  }

  disposeAll() {
    for (const view of this.views.values()) view.destroy();
    this.views.clear();
    this.activeId = null;
  }
}
