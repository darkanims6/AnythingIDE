import type { InstalledPlugin } from "./plugins/pluginTypes";

export type Eol = "LF" | "CRLF";

export interface EditorTab {
  id: string;
  path: string | null;
  title: string;
  content: string;
  savedContent: string;
  dirty: boolean;
  eol: Eol;
}

export interface PersistedTab {
  id: string;
  path: string | null;
  title: string;
  dirty: boolean;
  eol: Eol;
  content: string | null;
  savedContent: string | null;
}

export interface FileEntry {
  path: string;
  name: string;
  isDir: boolean;
}

export interface AppSettings {
  workspace: string | null;
  openTabs: string[];
  openTabSnapshots: PersistedTab[];
  activeTab: string | null;
  recentWorkspaces: string[];
  minimapEnabled: boolean;
  plugins: InstalledPlugin[];
  windowBounds: { x: number; y: number; width: number; height: number } | null;
}
