export interface PluginFile {
  path: string;
  content: string;
}

export interface PluginProfile {
  tagline: string;
  codingInstructions: string;
  starterFiles: PluginFile[];
}

export interface PluginManifest {
  schemaVersion: 1;
  id: string;
  name: string;
  version: string;
  author: string;
  description: string;
  capabilities: [];
  kind: "profile";
  profile: PluginProfile;
}

export interface InstalledPlugin {
  manifest: PluginManifest;
  enabled: boolean;
  source: "bundled" | "local";
}
