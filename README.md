# AnythingIDE

A lightweight desktop IDE for shaping around the way you work. AnythingIDE is built with Tauri, React, TypeScript, and CodeMirror.

## Features

- Workspace explorer, multi-file tabs, syntax highlighting, and quick file switching
- Configurable IDE profiles with coding guidance and optional project starter files
- Settings persistence, unsaved-buffer recovery, and common editor shortcuts

## Make it yours

Open **Plugins** in the toolbar and activate a profile:

- **Game Development** — game design brief and engine-agnostic workflow guidance
- **AI Vibe Coder** — iterative coding instructions and an idea brief
- **Web App** — product planning and web-development guidance

You can import additional JSON profile manifests from the plugin manager. The [static community catalog](plugins/catalog.json) lists downloadable examples. Download a manifest and import it locally. Profiles are configuration-only: they do not execute JavaScript, access workspace files directly, or connect to an AI model. The AI Vibe Coder profile provides instructions, not AI generation.

## Getting started

See the [starter guide](docs/STARTER.md) for requirements, development, and build instructions.
