import type { PluginManifest } from "./pluginTypes";
import { validatePluginManifest } from "./pluginUtils";

export async function readPluginFile(file: File): Promise<PluginManifest> {
  if (file.size > 200_000) throw new Error("Plugin file is larger than 200 KB.");
  return validatePluginManifest(JSON.parse(await file.text()));
}
