# AnythingIDE

A lightweight desktop IDE built with Tauri, React, TypeScript, and CodeMirror. AnythingIDE is designed to be shaped around the way you work: choose a workflow profile, add its starter files to a workspace, or import your own profile as JSON.

## Features

- **Workspace editing:** open folders, browse files, create/rename/delete files and folders, and switch between open tabs
- **Code editing:** CodeMirror syntax modes, line numbers, search and replace, minimap, cursor position, and LF/CRLF preservation
- **Quick navigation:** workspace file switcher with `Ctrl+P`, plus shortcuts for opening, saving, and creating files
- **Session recovery:** workspace, tabs, preferences, and unsaved buffers are persisted between launches
- **IDE profiles:** change the IDE's visible identity and workflow guidance, and optionally create profile-provided starter files

## Customize your IDE

Open **Plugins** in the toolbar. Add a profile, then enable it to make it the active profile. Only one profile is active at a time. The active profile changes the toolbar name and welcome message; its coding instructions and starter files are available in the profile details.

| Profile | Focus | Example starter files |
| --- | --- | --- |
| **Game Development** | Game design, engine-agnostic planning, and small playable iterations | `GAME_DESIGN.md`, `README.md` |
| **AI Vibe Coder** | Clear coding briefs, small changes, and human-reviewed iteration | `AI_INSTRUCTIONS.md`, `IDEA.md` |
| **Web App** | Product planning and practical web-development guidance | `PRODUCT_BRIEF.md`, `README.md` |

You can import a local `.json` or `.anythingplugin` file from the plugin manager. The [static community catalog](plugins/catalog.json) lists the bundled manifest files; community profiles can be downloaded from GitHub and imported the same way.

### Profile manifest format

Manifests are declarative JSON, not scripts. A profile uses schema version `1` and contains:

- `id`: unique lowercase letters, digits, dots, and hyphens
- `version`: semantic version, such as `1.0.0`
- `name`, `author`, and `description`
- `kind`: `"profile"`
- `capabilities`: an empty array
- `profile`: a `tagline`, `codingInstructions`, and up to 12 `starterFiles`

Each starter file has a single root-level `path` name and string `content`. The plugin manager displays the instructions and file contents before adding them. Creating files requires an open workspace, rejects names that already exist, and asks for confirmation.

Example:

```json
{
  "schemaVersion": 1,
  "id": "example.my-profile",
  "name": "My Profile",
  "version": "1.0.0",
  "author": "Your Name",
  "description": "A workflow for my project.",
  "kind": "profile",
  "capabilities": [],
  "profile": {
    "tagline": "A short welcome message.",
    "codingInstructions": "Describe how a coding partner should approach this project.",
    "starterFiles": [
      {
        "path": "PROJECT_BRIEF.md",
        "content": "# Project brief\n\nDescribe your project here.\n"
      }
    ]
  }
}
```

### Plugin and AI limitations

This release supports configuration profiles only. It does **not** execute third-party JavaScript, grant plugins direct workspace access, or download catalog entries inside the IDE. Review any community manifest before importing it. Starter files are the only workspace changes a profile can request, and the user must explicitly review and confirm their creation.

The **AI Vibe Coder** profile provides coding guidance and project brief templates; it does not connect to an AI model or generate code. AI providers, terminal integration, language servers, and Git tooling are not included yet.

## Getting started

See the [starter guide](docs/STARTER.md) for platform requirements and additional setup notes. From the repository root:

```sh
npm install
npm run tauri dev
```

Run the frontend type-check and production build with:

```sh
npm run build
```

Create a desktop package with:

```sh
npm run tauri build
```

## Keyboard shortcuts

| Shortcut | Action |
| --- | --- |
| `Ctrl+N` | New file |
| `Ctrl+O` | Open file |
| `Ctrl+Shift+O` | Open workspace folder |
| `Ctrl+S` | Save |
| `Ctrl+Shift+S` | Save as |
| `Ctrl+P` | Quick file switcher |
| `Ctrl+F` | Find |
| `Ctrl+H` | Replace |

## Project layout

```text
src/
  components/       Workbench UI, editor pane, and plugin manager
  editor/           CodeMirror lifecycle and editor configuration
  lib/              Tauri IPC wrappers and language-mode mapping
  plugins/          Plugin profile types, validation, and built-in loading
  state/            Workspace, tabs, settings, and persistence
  App.tsx           Workbench composition and keyboard shortcuts
  styles.css        Application theme
plugins/
  catalog.json      Static index of bundled profile manifests
  templates/        Importable JSON profiles
src-tauri/
  src/lib.rs        Native filesystem and settings commands
  tauri.conf.json   Desktop window and security configuration
docs/
  STARTER.md        Setup, feature, and extension notes
```
