import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { EditorManager } from "./editor/EditorManager";
import { EditorPane } from "./components/EditorPane";
import { PluginManager } from "./components/PluginManager";
import { WorkspaceTree } from "./components/WorkspaceTree";
import { createEntry, writeFile } from "./lib/commands";
import { languageForPath } from "./lib/languages";
import type { PluginFile, PluginManifest } from "./plugins/pluginTypes";
import { useEditorState } from "./state/useEditorState";

function fuzzyScore(query: string, value: string): number | null {
  const needle = query.toLowerCase();
  const haystack = value.toLowerCase();
  if (!needle) return 0;
  if (haystack.startsWith(needle)) return 1000 - haystack.length;
  const substring = haystack.indexOf(needle);
  if (substring >= 0) return 700 - substring - haystack.length / 100;
  let position = 0;
  let score = 0;
  for (const char of needle) {
    const found = haystack.indexOf(char, position);
    if (found < 0) return null;
    score += found === position ? 8 : Math.max(1, 5 - (found - position));
    position = found + 1;
  }
  return score - haystack.length / 100;
}

function QuickSwitcher({
  files,
  onChoose,
  onClose,
}: {
  files: string[];
  onChoose: (path: string) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => input.current?.focus(), []);
  const results = [...files]
    .map((path) => ({ path, score: fuzzyScore(query, path) }))
    .filter((entry): entry is { path: string; score: number } => entry.score !== null)
    .sort((left, right) => right.score - left.score)
    .slice(0, 60);
  useEffect(() => setSelectedIndex(0), [query]);
  return (
    <div className="modal-backdrop" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <div className="switcher" role="dialog" aria-label="Quick file switcher">
        <input
          aria-label="Search files"
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Escape") onClose();
            if (event.key === "ArrowDown" && results.length) {
              event.preventDefault();
              setSelectedIndex((current) => Math.min(current + 1, results.length - 1));
            }
            if (event.key === "ArrowUp" && results.length) {
              event.preventDefault();
              setSelectedIndex((current) => Math.max(current - 1, 0));
            }
            if (event.key === "Enter" && results[selectedIndex]) {
              onChoose(results[selectedIndex].path);
            }
          }}
          placeholder="Search files in workspace..."
          ref={input}
          value={query}
        />
        <div className="switcher-results">
          {results.map(({ path }, index) => (
            <button
              aria-selected={index === selectedIndex}
              key={path}
              onClick={() => onChoose(path)}
              type="button"
            >
              <span>{path.split(/[\\/]/).pop()}</span>
              <small>{path}</small>
            </button>
          ))}
          {results.length === 0 && <div className="empty-note">No matching files.</div>}
        </div>
        <div className="switcher-hint">↑↓ type to filter · Enter open · Esc close</div>
      </div>
    </div>
  );
}

export default function App() {
  const editor = useEditorState();
  const manager = useMemo(() => new EditorManager(), []);
  const [cursor, setCursor] = useState({ line: 1, column: 1 });
  const [quickSwitcher, setQuickSwitcher] = useState(false);
  const [pluginManagerOpen, setPluginManagerOpen] = useState(false);
  const knownTabs = useRef(new Set<string>());
  const activeTab = editor.activeTab;
  const activeProfile = editor.plugins.find((plugin) => plugin.enabled)?.manifest;
  const onChange = editor.updateContent;
  const onCursor = useCallback((line: number, column: number) => {
    setCursor({ line, column });
  }, []);

  useEffect(() => () => manager.disposeAll(), [manager]);

  useEffect(() => {
    const tabIds = new Set(editor.tabs.map((tab) => tab.id));
    for (const id of knownTabs.current) {
      if (!tabIds.has(id)) manager.dispose(id);
    }
    knownTabs.current = tabIds;
  }, [editor.tabs, manager]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const mod = event.ctrlKey || event.metaKey;
      if (!mod) return;
      const key = event.key.toLowerCase();
      if (key === "p") {
        event.preventDefault();
        setQuickSwitcher(true);
      } else if (key === "o" && event.shiftKey) {
        event.preventDefault();
        void editor.openWorkspaceDialog();
      } else if (key === "o") {
        event.preventDefault();
        void editor.openFileDialog();
      } else if (key === "n") {
        event.preventDefault();
        editor.newFile();
      } else if (key === "s") {
        event.preventDefault();
        editor.saveActive(event.shiftKey);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [editor]);

  const quickFiles = useMemo(() => [
    ...editor.workspaceFiles,
    ...editor.tabs.flatMap((tab) => tab.path ? [tab.path] : []),
  ].filter((path, index, list) => list.indexOf(path) === index), [editor.tabs, editor.workspaceFiles]);

  const chooseQuickFile = (path: string) => {
    setQuickSwitcher(false);
    void editor.openPath(path);
  };

  const installPlugin = (manifest: PluginManifest, source: "bundled" | "local") => {
    const previous = editor.plugins.find((plugin) => plugin.manifest.id === manifest.id);
    if (previous?.manifest.version === manifest.version) return;
    if (previous && !window.confirm(`Replace ${manifest.name} ${previous.manifest.version} with ${manifest.version}?`)) {
      return;
    }
    editor.setPlugins((current) => [
      ...current.filter((plugin) => plugin.manifest.id !== manifest.id),
      { manifest, enabled: false, source },
    ]);
  };

  const togglePlugin = (id: string) => {
    const enabling = editor.plugins.some((plugin) => plugin.manifest.id === id && !plugin.enabled);
    editor.setPlugins((current) => current.map((plugin) => ({
      ...plugin,
      enabled: plugin.manifest.id === id ? enabling : enabling ? false : plugin.enabled,
    })));
  };

  const applyStarterFiles = async (files: PluginFile[]) => {
    if (!editor.workspace) {
      editor.reportError(new Error("Open a workspace before adding starter files."));
      return;
    }
    const root = editor.workspace.replace(/[\\/]+$/, "");
    const existingPaths = new Set(editor.workspaceFiles.map((path) => path.toLowerCase()));
    const conflicts = files
      .map((file) => file.path)
      .filter((name) =>
        existingPaths.has(`${root}/${name}`.toLowerCase()) ||
        existingPaths.has(`${root}\\${name}`.toLowerCase()),
      );
    if (conflicts.length > 0) {
      editor.reportError(new Error(`Starter files already exist in the workspace: ${conflicts.join(", ")}.`));
      return;
    }
    if (!window.confirm(`Create ${files.length} starter file${files.length === 1 ? "" : "s"} in this workspace?\n\n${files.map((file) => file.path).join("\n")}`)) {
      return;
    }
    try {
      for (const file of files) {
        const path = await createEntry(editor.workspace, file.path, false);
        await writeFile(path, file.content, "LF");
      }
      await editor.refreshWorkspace();
    } catch (reason) {
      editor.reportError(reason);
    }
  };

  return (
    <main className="app-shell">
      <header className="toolbar">
        <div className="brand"><span className="brand-mark">A</span><strong>{activeProfile?.name ?? "AnythingIDE"}</strong></div>
        <div className="toolbar-actions">
          <button onClick={editor.newFile} title="New file (Ctrl+N)" type="button">New</button>
          <button onClick={() => void editor.openFileDialog()} title="Open file (Ctrl+O)" type="button">Open</button>
          <button onClick={() => void editor.openWorkspaceDialog()} title="Open folder (Ctrl+Shift+O)" type="button">Workspace</button>
          <button disabled={!activeTab} onClick={() => editor.saveActive()} title="Save (Ctrl+S)" type="button">Save</button>
          <button disabled={!activeTab} onClick={() => editor.saveActive(true)} title="Save As (Ctrl+Shift+S)" type="button">Save As</button>
          <span className="toolbar-divider" />
          <button
            aria-pressed={editor.minimapEnabled}
            className={editor.minimapEnabled ? "pressed" : ""}
            onClick={() => editor.setMinimapEnabled((current) => !current)}
            title="Toggle minimap"
            type="button"
          >Minimap</button>
          <button
            aria-pressed={pluginManagerOpen}
            className={pluginManagerOpen ? "pressed" : ""}
            onClick={() => setPluginManagerOpen(true)}
            title="Customize this IDE with plugins"
            type="button"
          >Plugins</button>
        </div>
        <span className="toolbar-spacer" />
        <button className="shortcut-button" onClick={() => setQuickSwitcher(true)} title="Quick Open (Ctrl+P)" type="button">⌕ <kbd>Ctrl P</kbd></button>
      </header>

      <div className="workbench">
        <WorkspaceTree
          files={editor.workspaceFiles}
          onError={editor.reportError}
          onOpen={(path) => void editor.openPath(path)}
          onRename={editor.renameOpenPath}
          onRefresh={() => void editor.refreshWorkspace()}
          onWorkspace={() => void editor.openWorkspaceDialog()}
          workspace={editor.workspace}
        />
        <section className="main-panel">
          <div className="tab-strip" role="tablist" aria-label="Open files">
            {editor.tabs.map((tab) => (
              <div
                aria-selected={tab.id === editor.activeId}
                className={`tab${tab.id === editor.activeId ? " active" : ""}`}
                key={tab.id}
                onAuxClick={(event) => {
                  if (event.button === 1) editor.closeTab(tab.id);
                }}
                onClick={() => editor.setActiveId(tab.id)}
                role="tab"
              >
                <span className={`dirty-indicator${tab.dirty ? " is-dirty" : ""}`} />
                <span className="tab-title">{tab.title}</span>
                <button
                  aria-label={`Close ${tab.title}`}
                  className="tab-close"
                  onClick={(event) => {
                    event.stopPropagation();
                    editor.closeTab(tab.id);
                  }}
                  type="button"
                >×</button>
              </div>
            ))}
            {editor.tabs.length === 0 && <span className="tab-empty">No open files</span>}
          </div>
          <div className="editor-area">
            {activeTab ? (
              <EditorPane
                key={activeTab.id}
                manager={manager}
                minimapEnabled={editor.minimapEnabled}
                onChange={onChange}
                onCursor={onCursor}
                tab={activeTab}
              />
            ) : (
              <div className="welcome">
                <div className="welcome-icon">A</div>
                <h1>{activeProfile?.name ?? "AnythingIDE"}</h1>
                <p>{activeProfile?.profile?.tagline ?? "A focused, lightweight place to work with text."}</p>
                <div className="welcome-actions">
                  <button onClick={editor.newFile} type="button">New file <kbd>Ctrl N</kbd></button>
                  <button onClick={() => void editor.openFileDialog()} type="button">Open file <kbd>Ctrl O</kbd></button>
                  <button onClick={() => void editor.openWorkspaceDialog()} type="button">Open folder <kbd>Ctrl Shift O</kbd></button>
                </div>
              </div>
            )}
          </div>
          <footer className="status-bar">
            <div className="status-left">
              <span>{editor.workspace?.split(/[\\/]/).pop() ?? "No workspace"}</span>
              {activeTab?.dirty && <span className="status-unsaved">Unsaved</span>}
            </div>
            <div className="status-right">
              {activeTab && <>
                <span>Ln {cursor.line}, Col {cursor.column}</span>
                <span>UTF-8</span>
                <span>{activeTab.eol}</span>
                <span>{languageForPath(activeTab.path).name}</span>
              </>}
              <span className="status-ready">{editor.ready ? "Ready" : "Loading"}</span>
            </div>
          </footer>
        </section>
      </div>
      {editor.error && (
        <div className="error-banner" role="alert">
          <span>{editor.error}</span>
          <button aria-label="Dismiss error" onClick={editor.clearError} type="button">×</button>
        </div>
      )}
      {quickSwitcher && (
        <QuickSwitcher
          files={quickFiles}
          onChoose={chooseQuickFile}
          onClose={() => setQuickSwitcher(false)}
        />
      )}
      {pluginManagerOpen && (
        <PluginManager
          installed={editor.plugins}
          onApplyFiles={applyStarterFiles}
          onClose={() => setPluginManagerOpen(false)}
          onError={editor.reportError}
          onInstall={installPlugin}
          onRemove={(id) => editor.setPlugins((current) => current.filter((plugin) => plugin.manifest.id !== id))}
          onToggle={togglePlugin}
          workspace={editor.workspace}
        />
      )}
    </main>
  );
}
