use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::{
    fs,
    path::{Component, Path, PathBuf},
    sync::Mutex,
};
use tauri::{Manager, PhysicalPosition, PhysicalSize, State, WindowEvent};

fn default_minimap_enabled() -> bool {
    true
}

fn default_plugins() -> Value {
    serde_json::json!([])
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(default)]
#[serde(rename_all = "camelCase")]
struct AppSettings {
    workspace: Option<String>,
    open_tabs: Vec<String>,
    open_tab_snapshots: Vec<PersistedTab>,
    active_tab: Option<String>,
    recent_workspaces: Vec<String>,
    #[serde(default = "default_minimap_enabled")]
    minimap_enabled: bool,
    #[serde(default = "default_plugins")]
    plugins: Value,
    window_bounds: Option<WindowBounds>,
}

impl Default for AppSettings {
    fn default() -> Self {
        Self {
            workspace: None,
            open_tabs: Vec::new(),
            open_tab_snapshots: Vec::new(),
            active_tab: None,
            recent_workspaces: Vec::new(),
            minimap_enabled: true,
            plugins: default_plugins(),
            window_bounds: None,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct PersistedTab {
    id: String,
    path: Option<String>,
    title: String,
    dirty: bool,
    eol: String,
    content: Option<String>,
    saved_content: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct WindowBounds {
    x: i32,
    y: i32,
    width: u32,
    height: u32,
}

struct SettingsStore {
    file: PathBuf,
    settings: Mutex<AppSettings>,
}

impl SettingsStore {
    fn new(file: PathBuf) -> Result<Self, String> {
        let settings = if file.exists() {
            let contents = fs::read_to_string(&file).map_err(|error| error.to_string())?;
            serde_json::from_str(&contents).map_err(|error| {
                format!("Could not parse settings at {}: {error}", file.display())
            })?
        } else {
            AppSettings::default()
        };
        Ok(Self {
            file,
            settings: Mutex::new(settings),
        })
    }

    fn get(&self) -> Result<AppSettings, String> {
        self.settings
            .lock()
            .map(|settings| settings.clone())
            .map_err(|_| "Settings lock is unavailable".to_string())
    }

    fn update(&self, settings: AppSettings) -> Result<(), String> {
        let mut current = self
            .settings
            .lock()
            .map_err(|_| "Settings lock is unavailable".to_string())?;
        let mut settings = settings;
        settings.window_bounds = current.window_bounds.clone();
        self.write(&settings)?;
        *current = settings;
        Ok(())
    }

    fn update_window_bounds(&self, bounds: WindowBounds) -> Result<(), String> {
        let mut current = self
            .settings
            .lock()
            .map_err(|_| "Settings lock is unavailable".to_string())?;
        let mut settings = current.clone();
        settings.window_bounds = Some(bounds);
        self.write(&settings)?;
        *current = settings;
        Ok(())
    }

    fn write(&self, settings: &AppSettings) -> Result<(), String> {
        let contents = serde_json::to_string_pretty(settings).map_err(|e| e.to_string())?;
        if let Some(parent) = self.file.parent() {
            fs::create_dir_all(parent).map_err(|e| e.to_string())?;
        }
        let temporary = self.file.with_extension("json.tmp");
        fs::write(&temporary, contents).map_err(|e| e.to_string())?;
        if self.file.exists() {
            fs::remove_file(&self.file).map_err(|e| e.to_string())?;
        }
        fs::rename(&temporary, &self.file).map_err(|e| e.to_string())?;
        Ok(())
    }
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct FileEntry {
    path: String,
    name: String,
    is_dir: bool,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct FileContent {
    content: String,
    eol: String,
}

struct StartupFiles(Vec<String>);

fn io_error(error: std::io::Error) -> String {
    error.to_string()
}

fn path_string(path: &Path) -> String {
    path.to_string_lossy().into_owned()
}

fn validate_name(name: &str) -> Result<(), String> {
    if name.trim().is_empty()
        || name == "."
        || name == ".."
        || name.contains('/')
        || name.contains('\\')
        || Path::new(name)
            .components()
            .any(|part| !matches!(part, Component::Normal(_)))
    {
        return Err("Enter a single file or folder name.".to_string());
    }
    Ok(())
}

#[tauri::command]
fn read_file(path: String) -> Result<FileContent, String> {
    let bytes = fs::read(&path).map_err(io_error)?;
    let content =
        String::from_utf8(bytes).map_err(|_| "This file is not valid UTF-8 text.".to_string())?;
    let eol = if content.contains("\r\n") {
        "CRLF"
    } else {
        "LF"
    };
    Ok(FileContent {
        content: content.replace("\r\n", "\n"),
        eol: eol.to_string(),
    })
}

#[tauri::command]
fn write_file(path: String, content: String, eol: String) -> Result<(), String> {
    let contents = if eol == "CRLF" {
        content.replace("\r\n", "\n").replace('\n', "\r\n")
    } else {
        content.replace("\r\n", "\n")
    };
    fs::write(path, contents).map_err(io_error)
}

#[tauri::command]
fn list_directory(path: String) -> Result<Vec<FileEntry>, String> {
    let mut entries = Vec::new();
    for entry in fs::read_dir(&path).map_err(io_error)? {
        let entry = entry.map_err(io_error)?;
        let file_type = entry.file_type().map_err(io_error)?;
        if file_type.is_symlink() || (!file_type.is_file() && !file_type.is_dir()) {
            continue;
        }
        let name = entry.file_name().to_string_lossy().into_owned();
        if file_type.is_dir()
            && matches!(
                name.as_str(),
                ".git" | "node_modules" | "target" | "dist" | ".venv"
            )
        {
            continue;
        }
        entries.push(FileEntry {
            path: path_string(&entry.path()),
            name,
            is_dir: file_type.is_dir(),
        });
    }
    entries.sort_by(|left, right| {
        right
            .is_dir
            .cmp(&left.is_dir)
            .then_with(|| left.name.to_lowercase().cmp(&right.name.to_lowercase()))
    });
    Ok(entries)
}

fn collect_workspace_files(directory: &Path, files: &mut Vec<String>) -> Result<(), String> {
    for entry in fs::read_dir(directory).map_err(io_error)? {
        let entry = entry.map_err(io_error)?;
        let file_type = entry.file_type().map_err(io_error)?;
        let name = entry.file_name().to_string_lossy().into_owned();
        if file_type.is_symlink()
            || (file_type.is_dir()
                && matches!(
                    name.as_str(),
                    ".git" | "node_modules" | "target" | "dist" | ".venv"
                ))
        {
            continue;
        }
        if file_type.is_dir() {
            collect_workspace_files(&entry.path(), files)?;
        } else if file_type.is_file() {
            files.push(path_string(&entry.path()));
        }
    }
    Ok(())
}

#[tauri::command]
fn list_workspace_files(path: String) -> Result<Vec<String>, String> {
    let mut files = Vec::new();
    collect_workspace_files(Path::new(&path), &mut files)?;
    files.sort_by_key(|file| file.to_lowercase());
    Ok(files)
}

#[tauri::command]
fn create_entry(parent: String, name: String, is_dir: bool) -> Result<String, String> {
    validate_name(&name)?;
    let path = Path::new(&parent).join(name);
    if is_dir {
        fs::create_dir(&path).map_err(io_error)?;
    } else {
        fs::OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(&path)
            .map_err(io_error)?;
    }
    Ok(path_string(&path))
}

#[tauri::command]
fn rename_entry(path: String, name: String) -> Result<String, String> {
    validate_name(&name)?;
    let source = PathBuf::from(path);
    let parent = source
        .parent()
        .ok_or_else(|| "The selected item has no parent directory.".to_string())?;
    let destination = parent.join(name);
    if destination.exists() {
        return Err(format!("{} already exists.", destination.display()));
    }
    fs::rename(&source, &destination).map_err(io_error)?;
    Ok(path_string(&destination))
}

#[tauri::command]
fn delete_entry(path: String) -> Result<(), String> {
    let metadata = fs::symlink_metadata(&path).map_err(io_error)?;
    if metadata.file_type().is_symlink() {
        return Err("Deleting symbolic links is not supported.".to_string());
    }
    if metadata.is_dir() {
        fs::remove_dir_all(path).map_err(io_error)
    } else {
        fs::remove_file(path).map_err(io_error)
    }
}

#[tauri::command]
fn load_settings(store: State<'_, SettingsStore>) -> Result<AppSettings, String> {
    store.get()
}

#[tauri::command]
fn save_settings(settings: AppSettings, store: State<'_, SettingsStore>) -> Result<(), String> {
    store.update(settings)
}

#[tauri::command]
fn get_startup_files(files: State<'_, StartupFiles>) -> Vec<String> {
    files.0.clone()
}

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            let config_file = app
                .path()
                .app_config_dir()
                .map_err(std::io::Error::other)?
                .join("settings.json");
            let store = SettingsStore::new(config_file).map_err(std::io::Error::other)?;
            if let Some(bounds) = store.get().map_err(std::io::Error::other)?.window_bounds {
                if let Some(window) = app.get_webview_window("main") {
                    window
                        .set_size(PhysicalSize::new(bounds.width, bounds.height))
                        .map_err(std::io::Error::other)?;
                    window
                        .set_position(PhysicalPosition::new(bounds.x, bounds.y))
                        .map_err(std::io::Error::other)?;
                }
            }
            app.manage(store);
            let startup_files = std::env::args_os()
                .skip(1)
                .map(PathBuf::from)
                .filter(|path| path.is_file())
                .map(|path| path_string(&path))
                .collect();
            app.manage(StartupFiles(startup_files));
            Ok(())
        })
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { .. } = event {
                let bounds = window.outer_position().and_then(|position| {
                    window.inner_size().map(|size| WindowBounds {
                        x: position.x,
                        y: position.y,
                        width: size.width,
                        height: size.height,
                    })
                });
                match bounds {
                    Ok(bounds) => {
                        let state = window.app_handle().state::<SettingsStore>();
                        if let Err(error) = state.update_window_bounds(bounds) {
                            eprintln!("Could not save window bounds: {error}");
                        }
                    }
                    Err(error) => eprintln!("Could not read window bounds: {error}"),
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            read_file,
            write_file,
            list_directory,
            list_workspace_files,
            create_entry,
            rename_entry,
            delete_entry,
            load_settings,
            save_settings,
            get_startup_files
        ])
        .run(tauri::generate_context!())
        .expect("error while running AnythingIDE");
}
