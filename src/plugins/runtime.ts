import type { PluginManifest } from "./pluginTypes";

export interface PluginOutput {
  text?: string;
  files?: { path: string; content: string }[];
}

export function runPlugin(manifest: PluginManifest, input: string): Promise<PluginOutput> {
  void manifest;
  void input;
  return Promise.reject(new Error("Executable plugin code is not supported by this build."));
}
