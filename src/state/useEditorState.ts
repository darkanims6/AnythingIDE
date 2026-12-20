import { useCallback, useEffect, useRef, useState } from "react";
import { open, save } from "@tauri-apps/plugin-dialog";
import {
  getStartupFiles,
  listWorkspaceFiles,
  loadSettings,
  readFile,
  saveSettings,
  writeFile,
} from "../lib/commands";
import type { AppSettings, EditorTab, Eol } from "../types";
import type { InstalledPlugin } from "../plugins/pluginTypes";
import { validateInstalledPlugins } from "../plugins/pluginUtils";
import { restoreOpenTab, serializeOpenTabs } from "./tabPersistence";

const defaultSettings: AppSettings = {
  workspace: null,
  openTabs: [],
  openTabSnapshots: [],
  activeTab: null,
  recentWorkspaces: [],
  minimapEnabled: true,
  plugins: [],
  windowBounds: null,
};

const samePath = (left: string | null, right: string) =>
  left !== null && left.toLowerCase() === right.toLowerCase();

function tabFromText(path: string | null, content: string, eol: Eol): EditorTab {
  const title = path?.split(/[\\/]/).pop() || "Untitled";
  return {
    id: path ?? `untitled:${crypto.randomUUID()}`,
    path,
    title,
    content,
    savedContent: content,
    dirty: path === null,
    eol,
  };
}

export function useEditorState() {
  const [tabs, setTabs] = useState<EditorTab[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [workspace, setWorkspace] = useState<string | null>(null);
  const [workspaceFiles, setWorkspaceFiles] = useState<string[]>([]);
  const [recentWorkspaces, setRecentWorkspaces] = useState<string[]>([]);
  const [minimapEnabled, setMinimapEnabled] = useState(true);
  const [plugins, setPlugins] = useState<InstalledPlugin[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [settingsLoaded, setSettingsLoaded] = useState(false);
  const saveTimer = useRef<number | undefined>(undefined);

  const reportError = useCallback((reason: unknown) => {
    setError(reason instanceof Error ? reason.message : String(reason));
  }, []);
  const clearError = useCallback(() => setError(null), []);

  const openPath = useCallback(async (path: string) => {
    const existing = tabs.find((tab) => samePath(tab.path, path));
    if (existing) {
      setActiveId(existing.id);
      return;
    }
    try {
      const file = await readFile(path);
      const tab = tabFromText(path, file.content, file.eol);
      setTabs((current) => [...current, tab]);
      setActiveId(tab.id);
      setError(null);
    } catch (reason) {
      reportError(reason);
    }
  }, [reportError, tabs]);

  useEffect(() => {
    let cancelled = false;
    const restore = async () => {
      try {
        const [settings, startupFiles] = await Promise.all([
          loadSettings(),
          getStartupFiles(),
        ]);
        if (cancelled) return;
        const restoredWorkspace = settings.workspace;
        setWorkspace(restoredWorkspace);
        setRecentWorkspaces(settings.recentWorkspaces);
        setMinimapEnabled(settings.minimapEnabled);
        try {
          setPlugins(validateInstalledPlugins(settings.plugins ?? []));
        } catch (reason) {
          reportError(reason);
          setPlugins([]);
        }
        if (restoredWorkspace) {
          try {
            setWorkspaceFiles(await listWorkspaceFiles(restoredWorkspace));
          } catch (reason) {
            reportError(reason);
          }
        }
        const restoredTabs: EditorTab[] = [];
        const restoredPaths = new Set<string>();
        const snapshots = settings.openTabSnapshots ?? [];
        for (const snapshot of snapshots) {
          if (snapshot.path === null) {
            restoredTabs.push(restoreOpenTab(snapshot));
            continue;
          }
          const normalizedPath = snapshot.path.toLowerCase();
          if (restoredPaths.has(normalizedPath)) continue;
          restoredPaths.add(normalizedPath);
          try {
            const diskFile = snapshot.dirty && snapshot.content !== null && snapshot.savedContent !== null
              ? undefined
              : await readFile(snapshot.path);
            restoredTabs.push(restoreOpenTab(snapshot, diskFile));
          } catch (reason) {
            reportError(reason);
          }
        }
        for (const path of [...settings.openTabs, ...startupFiles]) {
          const normalizedPath = path.toLowerCase();
          if (restoredPaths.has(normalizedPath)) continue;
          restoredPaths.add(normalizedPath);
          try {
            const file = await readFile(path);
            restoredTabs.push(tabFromText(path, file.content, file.eol));
          } catch (reason) {
            reportError(reason);
          }
        }
        if (cancelled) return;
        setTabs(restoredTabs);
        const requestedActive = startupFiles[0] ?? settings.activeTab;
        setActiveId(
          restoredTabs.find((tab) => tab.path === requestedActive || tab.id === requestedActive)?.id ??
          restoredTabs[0]?.id ??
          null,
        );
        setSettingsLoaded(true);
      } catch (reason) {
        if (!cancelled) reportError(reason);
      } finally {
        if (!cancelled) setReady(true);
      }
    };
    void restore();
    return () => { cancelled = true; };
  }, [reportError]);

  useEffect(() => {
    if (!ready || !settingsLoaded) return;
    window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => {
      const activeTab = tabs.find((tab) => tab.id === activeId);
      void saveSettings({
        ...defaultSettings,
        workspace,
        openTabs: tabs.flatMap((tab) => tab.path ? [tab.path] : []),
        openTabSnapshots: serializeOpenTabs(tabs),
        activeTab: activeTab?.id ?? null,
        recentWorkspaces,
        minimapEnabled,
        plugins,
      }).catch(reportError);
    }, 350);
    return () => window.clearTimeout(saveTimer.current);
  }, [activeId, minimapEnabled, plugins, ready, recentWorkspaces, reportError, settingsLoaded, tabs, workspace]);

  const updateContent = useCallback((id: string, content: string) => {
    setTabs((current) => current.map((tab) => {
      if (tab.id !== id) return tab;
      return { ...tab, content, dirty: content !== tab.savedContent };
    }));
  }, []);

  const openFileDialog = useCallback(async () => {
    try {
      const selected = await open({ multiple: true, directory: false });
      for (const path of selected ? Array.isArray(selected) ? selected : [selected] : []) {
        await openPath(path);
      }
    } catch (reason) {
      reportError(reason);
    }
  }, [openPath, reportError]);

  const openWorkspaceDialog = useCallback(async () => {
    try {
      const selected = await open({ directory: true, multiple: false });
      if (!selected || Array.isArray(selected)) return;
      const files = await listWorkspaceFiles(selected);
      setWorkspace(selected);
      setWorkspaceFiles(files);
      setRecentWorkspaces((current) => [
        selected,
        ...current.filter((path) => path.toLowerCase() !== selected.toLowerCase()),
      ].slice(0, 10));
      setError(null);
    } catch (reason) {
      reportError(reason);
    }
  }, [reportError]);

  const refreshWorkspace = useCallback(async () => {
    if (!workspace) return;
    try {
      setWorkspaceFiles(await listWorkspaceFiles(workspace));
    } catch (reason) {
      reportError(reason);
    }
  }, [reportError, workspace]);

  const renameOpenPath = useCallback((oldPath: string, newPath: string) => {
    const oldPrefix = `${oldPath.replace(/[\\/]+$/, "")}/`;
    const oldWindowsPrefix = `${oldPath.replace(/[\\/]+$/, "")}\\`;
    const replacements = new Map<string, string>();
    setTabs((current) => current.map((tab) => {
      if (!tab.path) return tab;
      const newTabPath = tab.path === oldPath
        ? newPath
        : tab.path.startsWith(oldPrefix)
          ? `${newPath}/${tab.path.slice(oldPrefix.length)}`
          : tab.path.startsWith(oldWindowsPrefix)
            ? `${newPath}\\${tab.path.slice(oldWindowsPrefix.length)}`
            : tab.path;
      if (newTabPath === tab.path) return tab;
      replacements.set(tab.id, newTabPath);
      return {
        ...tab,
        id: newTabPath,
        path: newTabPath,
        title: newTabPath.split(/[\\/]/).pop() ?? newTabPath,
      };
    }));
    setActiveId((current) => current ? replacements.get(current) ?? current : null);
  }, []);

  const newFile = useCallback(() => {
    const tab = tabFromText(null, "", "LF");
    setTabs((current) => [...current, tab]);
    setActiveId(tab.id);
  }, []);

  const saveTab = useCallback(async (id: string, saveAs = false) => {
    const tab = tabs.find((candidate) => candidate.id === id);
    if (!tab) return;
    try {
      const path = saveAs || !tab.path
        ? await save({ defaultPath: tab.title === "Untitled" ? undefined : tab.title })
        : tab.path;
      if (!path) return;
      const conflictingTab = tabs.find((candidate) =>
        candidate.id !== id && samePath(candidate.path, path),
      );
      if (conflictingTab) {
        setActiveId(conflictingTab.id);
        throw new Error(`${path} is already open in another tab.`);
      }
      await writeFile(path, tab.content, tab.eol);
      setTabs((current) => current.map((candidate) =>
        candidate.id === id
          ? {
              ...candidate,
              id: path,
              path,
              title: path.split(/[\\/]/).pop() ?? path,
              savedContent: candidate.content,
              dirty: false,
            }
          : candidate,
      ));
      setActiveId((current) => current === id ? path : current);
      setError(null);
    } catch (reason) {
      reportError(reason);
    }
  }, [reportError, tabs]);

  const saveActive = useCallback((saveAs = false) => {
    if (activeId) void saveTab(activeId, saveAs);
  }, [activeId, saveTab]);

  const closeTab = useCallback((id: string) => {
    const tab = tabs.find((candidate) => candidate.id === id);
    if (!tab) return;
    if (tab.dirty && !window.confirm(`Discard unsaved changes to ${tab.title}?`)) return;
    setTabs((current) => {
      const remaining = current.filter((candidate) => candidate.id !== id);
      if (activeId === id) {
        const oldIndex = current.findIndex((candidate) => candidate.id === id);
        setActiveId(remaining[Math.min(oldIndex, remaining.length - 1)]?.id ?? null);
      }
      return remaining;
    });
  }, [activeId, tabs]);

  return {
    activeId,
    activeTab: tabs.find((tab) => tab.id === activeId) ?? null,
    closeTab,
    clearError,
    error,
    newFile,
    minimapEnabled,
    openFileDialog,
    openPath,
    plugins,
    openWorkspaceDialog,
    ready,
    refreshWorkspace,
    reportError,
    renameOpenPath,
    saveActive,
    saveTab,
    setMinimapEnabled,
    setPlugins,
    updateContent,
    setActiveId,
    setWorkspace,
    setWorkspaceFiles,
    tabs,
    workspace,
    workspaceFiles,
  };
}
