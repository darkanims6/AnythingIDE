import { useMemo, useRef, useState } from "react";
import { readPluginFile } from "../plugins/catalog";
import { bundledPlugins } from "../plugins/builtins";
import type { InstalledPlugin, PluginManifest, PluginProfile } from "../plugins/pluginTypes";

type PluginSource = InstalledPlugin["source"];
type PluginSection = "templates" | "installed";

interface Props {
  installed: InstalledPlugin[];
  workspace: string | null;
  onClose: () => void;
  onError: (reason: unknown) => void;
  onInstall: (manifest: PluginManifest, source: PluginSource) => void;
  onToggle: (id: string) => void;
  onRemove: (id: string) => void;
  onApplyFiles: (files: PluginProfile["starterFiles"]) => Promise<void>;
}

export function PluginManager({
  installed,
  workspace,
  onClose,
  onError,
  onInstall,
  onToggle,
  onRemove,
  onApplyFiles,
}: Props) {
  const [section, setSection] = useState<PluginSection>("templates");
  const fileInput = useRef<HTMLInputElement>(null);
  const installedById = useMemo(
    () => new Map(installed.map((plugin) => [plugin.manifest.id, plugin])),
    [installed],
  );

  async function importPlugin(file: File | undefined) {
    if (!file) return;
    try {
      const manifest = await readPluginFile(file);
      onInstall(manifest, "local");
      setSection("installed");
    } catch (reason) {
      onError(reason);
    } finally {
      if (fileInput.current) fileInput.current.value = "";
    }
  }

  function togglePlugin(plugin: PluginManifest) {
    const installedPlugin = installedById.get(plugin.id);
    if (!installedPlugin) {
      onInstall(plugin, section === "templates" ? "bundled" : "local");
      return;
    }
    onToggle(plugin.id);
  }

  const visiblePlugins = section === "templates"
    ? bundledPlugins
    : installed.map((plugin) => plugin.manifest);

  return (
    <div className="modal-backdrop plugin-backdrop" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <section aria-label="Plugin manager" aria-modal="true" className="plugin-manager" role="dialog">
        <header className="plugin-header">
          <div>
            <h2>Make AnythingIDE yours</h2>
            <p>Configuration profiles reshape the IDE around a specific workflow. No plugin code is executed.</p>
          </div>
          <button aria-label="Close plugin manager" className="plugin-close" onClick={onClose} type="button">×</button>
        </header>
        <nav aria-label="Plugin sections" className="plugin-tabs">
          <button aria-current={section === "templates" ? "page" : undefined} onClick={() => setSection("templates")} type="button">Templates</button>
          <button aria-current={section === "installed" ? "page" : undefined} onClick={() => setSection("installed")} type="button">Installed ({installed.length})</button>
          <span />
          <input
            accept=".json,.anythingplugin"
            aria-label="Import plugin file"
            className="plugin-file-input"
            onChange={(event) => void importPlugin(event.target.files?.[0])}
            ref={fileInput}
            type="file"
          />
          <button className="plugin-import" onClick={() => fileInput.current?.click()} type="button">Import plugin</button>
        </nav>
        <div className="plugin-community">
          Community profile packs are downloaded and imported locally.{" "}
          <a href="https://github.com/darkanims6/AnythingIDE/blob/main/plugins/catalog.json" rel="noreferrer" target="_blank">
            Browse the GitHub catalog
          </a>
        </div>
        <div className="plugin-list">
          {visiblePlugins.map((manifest) => {
            const record = installedById.get(manifest.id);
            const profile = manifest.profile;
            const isInstalled = Boolean(record);
            return (
              <article className="plugin-card" key={`${manifest.id}:${manifest.version}`}>
                <div className="plugin-card-heading">
                  <div>
                    <h3>{manifest.name}</h3>
                    <div className="plugin-meta">v{manifest.version} · {manifest.author} · configuration profile</div>
                  </div>
                  <span className={`plugin-badge${record?.enabled ? " is-enabled" : ""}`}>
                    {record?.enabled ? "Active profile" : isInstalled ? "Installed" : "Available"}
                  </span>
                </div>
                <p className="plugin-description">{manifest.description}</p>
                <div className="plugin-tagline">{profile.tagline}</div>
                <details className="plugin-guidance">
                  <summary>View coding instructions</summary>
                  <pre>{profile.codingInstructions}</pre>
                </details>
                {profile.starterFiles.length > 0 && (
                  <details className="plugin-guidance">
                    <summary>Review starter files ({profile.starterFiles.length})</summary>
                    {profile.starterFiles.map((file) => (
                      <details key={file.path}>
                        <summary>{file.path}</summary>
                        <pre>{file.content}</pre>
                      </details>
                    ))}
                  </details>
                )}
                <div className="plugin-card-actions">
                  {record?.enabled && profile.starterFiles.length > 0 && (
                    <button
                      disabled={!workspace}
                      onClick={() => void onApplyFiles(profile.starterFiles)}
                      title={!workspace ? "Open a workspace before creating files" : undefined}
                      type="button"
                    >Add starter files</button>
                  )}
                  <button
                    className="plugin-primary"
                    onClick={() => togglePlugin(manifest)}
                    type="button"
                  >
                    {record?.enabled ? "Disable" : isInstalled ? "Enable" : "Add to IDE"}
                  </button>
                  {record && section === "installed" && (
                    <button className="plugin-remove" onClick={() => onRemove(manifest.id)} type="button">Uninstall</button>
                  )}
                </div>
              </article>
            );
          })}
          {section === "templates" && visiblePlugins.length === 0 && <div className="plugin-empty">No templates are bundled.</div>}
          {section === "installed" && visiblePlugins.length === 0 && (
            <div className="plugin-empty">No plugins installed yet. Add a template or import a plugin manifest.</div>
          )}
        </div>
        <footer className="plugin-footer">
          <span>This release supports JSON profiles only: no arbitrary plugin execution or in-app downloads.</span>
          <button onClick={onClose} type="button">Done</button>
        </footer>
      </section>
    </div>
  );
}
