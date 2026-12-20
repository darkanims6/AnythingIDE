import { useEffect, useState } from "react";
import { createEntry, deleteEntry, listDirectory, renameEntry } from "../lib/commands";
import type { FileEntry } from "../types";

interface Props {
  files: string[];
  workspace: string | null;
  onOpen: (path: string) => void;
  onRename: (oldPath: string, newPath: string) => void;
  onRefresh: () => void;
  onWorkspace: () => void;
  onError: (reason: unknown) => void;
}

export function WorkspaceTree({ files, workspace, onOpen, onRename, onRefresh, onWorkspace, onError }: Props) {
  const [entries, setEntries] = useState<FileEntry[]>([]);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [directories, setDirectories] = useState<Record<string, FileEntry[]>>({});

  useEffect(() => {
    let cancelled = false;
    if (!workspace) {
      setEntries([]);
      return;
    }
    void listDirectory(workspace).then((items) => {
      if (!cancelled) setEntries(items);
    }).catch(onError);
    return () => { cancelled = true; };
  }, [files, onError, workspace]);

  async function toggleDirectory(entry: FileEntry) {
    const next = new Set(expanded);
    if (next.has(entry.path)) {
      next.delete(entry.path);
      setExpanded(next);
      return;
    }
    try {
      const children = await listDirectory(entry.path);
      setDirectories((current) => ({ ...current, [entry.path]: children }));
      next.add(entry.path);
      setExpanded(next);
    } catch (reason) {
      onError(reason);
    }
  }

  async function createChild(parent: string, isDir: boolean) {
    const name = window.prompt(`New ${isDir ? "folder" : "file"} name`);
    if (!name) return;
    try {
      await createEntry(parent, name, isDir);
      if (expanded.has(parent)) {
        const children = await listDirectory(parent);
        setDirectories((current) => ({ ...current, [parent]: children }));
      }
      onRefresh();
    } catch (reason) {
      onError(reason);
    }
  }

  async function rename(item: FileEntry) {
    const name = window.prompt("Rename to", item.name);
    if (!name || name === item.name) return;
    try {
      const newPath = await renameEntry(item.path, name);
      onRename(item.path, newPath);
      setExpanded(new Set());
      setDirectories({});
      onRefresh();
    } catch (reason) {
      onError(reason);
    }
  }

  async function remove(item: FileEntry) {
    const description = item.isDir ? "folder and all its contents" : "file";
    if (!window.confirm(`Delete ${description} "${item.name}"?`)) return;
    try {
      await deleteEntry(item.path);
      setExpanded(new Set());
      setDirectories({});
      onRefresh();
    } catch (reason) {
      onError(reason);
    }
  }

  const renderEntry = (item: FileEntry, depth: number) => (
    <div key={item.path}>
      <div className="tree-row" style={{ paddingLeft: `${10 + depth * 14}px` }}>
        <button
          className={`tree-entry${item.isDir ? " folder-entry" : ""}`}
          onClick={() => item.isDir ? void toggleDirectory(item) : onOpen(item.path)}
          title={item.path}
          type="button"
        >
          <span className="tree-glyph">{item.isDir ? (expanded.has(item.path) ? "⌄" : "›") : "·"}</span>
          <span className="tree-name">{item.name}</span>
        </button>
        <div className="tree-actions">
          {item.isDir && <button aria-label={`New file in ${item.name}`} onClick={() => void createChild(item.path, false)} type="button">+</button>}
          {item.isDir && <button aria-label={`New folder in ${item.name}`} onClick={() => void createChild(item.path, true)} type="button">▣</button>}
          <button aria-label={`Rename ${item.name}`} onClick={() => void rename(item)} type="button">↗</button>
          <button aria-label={`Delete ${item.name}`} onClick={() => void remove(item)} type="button">×</button>
        </div>
      </div>
      {item.isDir && expanded.has(item.path) &&
        (directories[item.path] ?? []).map((child) => renderEntry(child, depth + 1))}
    </div>
  );

  return (
    <aside className="sidebar">
      <div className="sidebar-heading">
        <span>EXPLORER</span>
        <div>
          {workspace && <button aria-label="New file in workspace" onClick={() => void createChild(workspace, false)} type="button">+</button>}
          {workspace && <button aria-label="New folder in workspace" onClick={() => void createChild(workspace, true)} type="button">▣</button>}
          <button aria-label="Open workspace" onClick={onWorkspace} type="button">⌂</button>
        </div>
      </div>
      {workspace ? (
        <>
          <div className="workspace-name" title={workspace}>{workspace.split(/[\\/]/).pop()}</div>
          <div className="tree-list">
            {entries.length === 0
              ? <div className="empty-note">This folder is empty.</div>
              : entries.map((entry) => renderEntry(entry, 0))}
          </div>
        </>
      ) : (
        <button className="open-workspace" onClick={onWorkspace} type="button">Open a folder to get started</button>
      )}
    </aside>
  );
}
