# AnythingIDE starter

A lightweight, Windows-first desktop text editor built with Tauri 2, Rust, React, TypeScript, Vite, and CodeMirror 6. This MVP concentrates on file editing and a clean workspace shell; terminal, LSP, Git, and AI integrations are intentionally not included yet.

## Requirements

- Windows 10/11 with WebView2 Runtime
- Node.js 20.19+ or 22.12+
- Rust stable with the MSVC build tools (`x86_64-pc-windows-msvc`)
- Microsoft C++ Build Tools and Windows SDK

See the [Tauri prerequisites](https://tauri.app/start/prerequisites/) for platform-specific setup.

## Run and build

```powershell
npm install
npm run tauri dev
```

Create Windows installers:

```powershell
npm run tauri build
```

MSI and NSIS installers are generated under `src-tauri/target/release/bundle/`.

Run the frontend type-check and production build:

```powershell
npm run build
```

## Included in the starter

- Workspace folder tree with file/folder creation, rename, delete, and open
- Multi-file tabs with active state, dirty indicators, close buttons, and middle-click close
- CodeMirror 6 syntax modes, line numbers, indentation, undo/redo, search/replace panel, and clickable minimap
- Save, Save As, file/folder dialogs, Ctrl+P workspace file search, and common keyboard shortcuts
- Configuration plugin profiles with Game Development, AI Vibe Coder, and Web App starter packs
- UTF-8 status, LF/CRLF preservation, cursor position, and language mode
- JSON settings in the Tauri app config directory for window geometry, open tabs, active tab, recent workspaces, minimap preference, and recovery of untitled/unsaved editor buffers
- Startup file arguments and Windows file associations for common text and source extensions
- Native window controls, retaining Windows snap/minimize/maximize behavior

Shortcuts: `Ctrl+N` new file, `Ctrl+O` open file, `Ctrl+Shift+O` open folder, `Ctrl+S` save, `Ctrl+Shift+S` Save As, `Ctrl+P` quick switcher, `Ctrl+F` find, and `Ctrl+H` replace.

## Project layout

```text
src/
  components/       Workspace tree and editor pane
  editor/           CodeMirror editor instance lifecycle
  lib/              Tauri IPC wrappers and language-mode mapping
  plugins/          Plugin profile validation and bundled profile loading
  state/            Workspace, tabs, persistence, and save state
  App.tsx           Workbench composition and shortcuts
  styles.css        Dark desktop theme
plugins/
  templates/        Importable JSON starter profiles
src-tauri/
  src/lib.rs        Native filesystem/configuration commands
  capabilities/     Tauri command and dialog permissions
  tauri.conf.json   Window, bundle, and file-association settings
docs/
  STARTER.md        Setup, feature, and extension notes
```

## Plugin profiles

Open **Plugins** in the toolbar to activate one profile. Profiles change the IDE's name and welcome guidance, provide coding instructions, and can add their declared starter files to the open workspace. The AI Vibe Coder profile supplies prompt guidance and project brief files; it does not connect to an AI model.

Plugin manifests are JSON configuration only. Import a `.json` file or `.anythingplugin` file from the plugin manager. A manifest has `schemaVersion: 1`, a unique lowercase `id`, a semantic `version`, `author`, `description`, `kind: "profile"`, an empty `capabilities` array, and a `profile` object with:

- `tagline`: short welcome text
- `codingInstructions`: workflow guidance shown in the plugin manager
- `starterFiles`: up to 12 files, each with a single root-level `path` name and string `content`

Starter files are created only after the user requests it, after checking for existing names and confirming the write. Profile manifests do not execute JavaScript and cannot read workspace files. Browse the static GitHub catalog from the plugin manager, download a JSON manifest, then import it locally. This release does not execute arbitrary plugin code or fetch catalog entries in-app; review any community manifest before importing it.

## Extension seams

- **Terminal:** add a terminal panel alongside the editor area in `src/App.tsx`; keep process creation and streaming behind dedicated Rust commands or a plugin.
- **LSP:** add a client service under `src/lib` and connect it to CodeMirror through language-server protocol adapters without moving workspace or tab state into the editor.
- **Git diff:** compose a diff view as another editor surface and reuse file IPC and the active-tab model.
- **AI provider:** the profile system carries coding instructions, but actual AI generation needs a separate provider integration and explicit credential handling.

Rust commands are in `src-tauri/src/lib.rs`; TypeScript wrappers are in `src/lib/commands.ts`. Editor instances are isolated in `src/editor/EditorManager.ts`.
