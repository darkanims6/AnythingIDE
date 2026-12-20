import type {
  InstalledPlugin,
  PluginManifest,
  PluginProfile,
} from "./pluginTypes";

const maxTextLength = 100_000;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function requiredText(value: unknown, label: string, maximum = 500): string {
  if (typeof value !== "string" || value.trim().length === 0 || value.length > maximum) {
    throw new Error(`${label} must be a non-empty string no longer than ${maximum} characters.`);
  }
  return value;
}

function validateCapabilities(value: unknown): [] {
  if (!Array.isArray(value) || value.length > 0) {
    throw new Error("Configuration profiles cannot request capabilities.");
  }
  return [];
}

function parseProfile(value: unknown): PluginProfile {
  if (!isRecord(value) || !Array.isArray(value.starterFiles) || value.starterFiles.length > 12) {
    throw new Error("Plugin profile must include no more than 12 starter files.");
  }
  const starterFiles = value.starterFiles.map((file): PluginProfile["starterFiles"][number] => {
    if (!isRecord(file)) throw new Error("Plugin starter files must be objects.");
    const path = requiredText(file.path, "Starter file name", 120);
    if (path === "." || path === ".." || /[\\/:\0]/.test(path) || path.trim() !== path) {
      throw new Error(`Starter file "${path}" must be a single file name without a path.`);
    }
    if (typeof file.content !== "string" || file.content.length > maxTextLength) {
      throw new Error(`Starter file "${path}" content is invalid or too large.`);
    }
    return { path, content: file.content };
  });
  const names = new Set<string>();
  for (const file of starterFiles) {
    const key = file.path.toLowerCase();
    if (names.has(key)) throw new Error(`Duplicate starter file name: ${file.path}.`);
    names.add(key);
  }
  return {
    tagline: requiredText(value.tagline, "Profile tagline", 300),
    codingInstructions: requiredText(value.codingInstructions, "Coding instructions", 10_000),
    starterFiles,
  };
}

export function validatePluginManifest(input: unknown): PluginManifest {
  if (!isRecord(input)) throw new Error("Plugin manifest must be a JSON object.");
  if (input.schemaVersion !== 1) throw new Error("Unsupported plugin manifest schema version.");
  const id = requiredText(input.id, "Plugin ID", 80);
  if (!/^[a-z0-9][a-z0-9.-]*$/.test(id)) {
    throw new Error("Plugin ID may contain lowercase letters, numbers, dots, and hyphens.");
  }
  const version = requiredText(input.version, "Plugin version", 40);
  if (!/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(version)) {
    throw new Error("Plugin version must use semantic version format, such as 1.0.0.");
  }
  if (input.kind !== "profile") {
    throw new Error("Executable plugin code is not supported by this build; import a configuration profile instead.");
  }
  const manifest: PluginManifest = {
    schemaVersion: 1,
    id,
    name: requiredText(input.name, "Plugin name", 100),
    version,
    author: requiredText(input.author, "Plugin author", 100),
    description: requiredText(input.description, "Plugin description", 500),
    capabilities: validateCapabilities(input.capabilities),
    kind: input.kind,
    profile: parseProfile(input.profile),
  };

  if (input.executable !== undefined) {
    throw new Error("Profile plugins cannot include executable code.");
  }
  return manifest;
}

export function validateInstalledPlugins(input: unknown): InstalledPlugin[] {
  if (!Array.isArray(input)) throw new Error("Saved plugin settings must be an array.");
  const ids = new Set<string>();
  return input.map((item): InstalledPlugin => {
    if (!isRecord(item)) throw new Error("Saved plugin record must be an object.");
    const manifest = validatePluginManifest(item.manifest);
    if (ids.has(manifest.id)) throw new Error(`Duplicate installed plugin: ${manifest.id}.`);
    ids.add(manifest.id);
    if (typeof item.enabled !== "boolean") throw new Error(`Saved state for ${manifest.name} is invalid.`);
    if (item.source !== "bundled" && item.source !== "local") {
      throw new Error(`Saved source for ${manifest.name} is invalid.`);
    }
    return { manifest, enabled: item.enabled, source: item.source };
  });
}
