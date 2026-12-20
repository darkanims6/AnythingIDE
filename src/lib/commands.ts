import { invoke } from "@tauri-apps/api/core";
import type { AppSettings, FileEntry } from "../types";

export interface ReadFileResult {
  content: string;
  eol: "LF" | "CRLF";
}

export const readFile = (path: string) =>
  invoke<ReadFileResult>("read_file", { path });

export const writeFile = (path: string, content: string, eol: "LF" | "CRLF") =>
  invoke<void>("write_file", { path, content, eol });

export const listDirectory = (path: string) =>
  invoke<FileEntry[]>("list_directory", { path });

export const listWorkspaceFiles = (path: string) =>
  invoke<string[]>("list_workspace_files", { path });

export const createEntry = (parent: string, name: string, isDir: boolean) =>
  invoke<string>("create_entry", { parent, name, isDir });

export const renameEntry = (path: string, name: string) =>
  invoke<string>("rename_entry", { path, name });

export const deleteEntry = (path: string) =>
  invoke<void>("delete_entry", { path });

export const loadSettings = () => invoke<AppSettings>("load_settings");

export const saveSettings = (settings: AppSettings) =>
  invoke<void>("save_settings", { settings });

export const getStartupFiles = () => invoke<string[]>("get_startup_files");
