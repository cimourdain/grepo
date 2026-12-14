//! The commands the page calls: one per method of `window.api` (`frontend/src/shared/ipc-contract.ts`).
//! Everything the page sends is untrusted and checked here: an action only runs on repositories
//! the last inspection saved, a theme must be an included or saved custom one.

use crate::actions::{
    parse_repository_action, run_repository_action as run_action_on, ActionEnvironment,
};
use crate::clone::{clone_repository, run_git, GitRunner};
use crate::config::{
    custom_theme_name_of, custom_theme_selection, expand_path, is_absolute_path,
    parse_theme_selection, validate_update_check_hours, ConfigLocation, SettingsStore,
    DEFAULT_COLOR_THEME,
};
use crate::desktop::{self, is_external_link_allowed};
use crate::exchange::{
    export_file_name, parse_export_file, summarize, ExchangeData, SettingsExchange,
};
use crate::git_profiles::{GitProfiles, ProfileServices};
use crate::github_api::GithubApiError;
use crate::github_data::{enabled_teams, parse_query, SavedRepositories};
use crate::images::ImageLoader;
use crate::inspect::{has_git_entry, inspect_account, inspect_repositories, mark_local};
use crate::presets::PresetStore;
use crate::repositories::{
    decorate_inventory, decorate_pull_requests, read_current_branch, scan_repositories,
    RepositoryStore,
};
use crate::rules::RulesStore;
use crate::themes::CustomThemesStore;
use crate::tools::ToolsStore;
use crate::updates::AppUpdates;
use crate::views::ViewsStore;
use chrono::{Local, SecondsFormat, Utc};
use serde_json::{json, Value};
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};
use tauri::{AppHandle, Emitter, State, WebviewWindow};
use tauri_plugin_dialog::DialogExt;
#[cfg(not(target_os = "linux"))]
use tauri_plugin_opener::OpenerExt;

/// An import file is a few KB; this only refuses a wrong file.
const MAX_IMPORT_BYTES: u64 = 5_000_000;

/// What the commands use.
pub struct AppState {
    pub home: String,
    pub location: ConfigLocation,
    pub settings: SettingsStore,
    pub repositories: RepositoryStore,
    pub rules: RulesStore,
    pub views: ViewsStore,
    pub tools: ToolsStore,
    pub themes: CustomThemesStore,
    pub presets: PresetStore,
    pub images: Arc<ImageLoader>,
    /// The icons of the custom tools.
    pub tool_icons: Arc<ImageLoader>,
    /// The git profiles (Settings → Git), each with its own login, organizations, repositories
    /// and pull requests.
    pub profiles: GitProfiles,
    pub exchange: SettingsExchange,
    pub updates: Arc<AppUpdates>,
    pub run_git: GitRunner,
    /// The checked import file waiting for `apply_import`.
    pub pending_import: Mutex<Option<ExchangeData>>,
}

fn ok() -> Value {
    json!({ "success": true })
}

fn fail(message: impl std::fmt::Display) -> Value {
    json!({ "success": false, "message": message.to_string() })
}

fn outcome(result: Result<(), String>) -> Value {
    result.map_or_else(fail, |()| ok())
}

fn to_json<T: serde::Serialize>(value: &T) -> Value {
    serde_json::to_value(value).unwrap_or(Value::Null)
}

impl AppState {
    /// The saved repositories with the clean names and tags the rules give.
    async fn decorated(&self) -> crate::repositories::RepositoryInventory {
        let rules = self.rules.read();
        self.images.prefetch(&rules).await;
        decorate_inventory(
            self.repositories.read(),
            &rules,
            &self.images,
            &read_current_branch,
            &self.saved_pull_requests(),
        )
    }

    /// The pull requests the profiles' last fetches saved, all together.
    fn saved_pull_requests(&self) -> Vec<crate::repositories::FoundPullRequest> {
        self.profiles
            .all()
            .iter()
            .flat_map(|profile| profile.pull_requests.read().pull_requests)
            .collect()
    }

    /// Starts or restarts the background release checks from the saved frequency.
    pub fn schedule_update_checks(&self) {
        self.updates
            .schedule(self.settings.read().update_check_hours);
    }

    /// Reads the local repositories again and saves them; the previous inspection stays on failure.
    fn rescan(&self) -> Result<(), String> {
        self.repositories.write(&scan_repositories(
            &self.settings.expanded_local_repos_paths(),
        )?)
    }
}

// --- Window ---

#[tauri::command]
pub fn get_window_chrome(window: WebviewWindow) -> Value {
    json!({
        "drawsControls": !cfg!(target_os = "macos"),
        "maximized": window.is_maximized().unwrap_or(false)
    })
}

#[tauri::command]
pub fn apply_window_control(window: WebviewWindow, control: Value) {
    match control.as_str() {
        Some("minimize") => {
            let _ = window.minimize();
        }
        Some("close") => {
            let _ = window.close();
        }
        // The title bar the page draws is pressed: the system moves the window.
        Some("start-drag") => {
            let _ = window.start_dragging();
        }
        Some("toggle-maximize") => {
            if window.is_maximized().unwrap_or(false) {
                let _ = window.unmaximize();
            } else {
                let _ = window.maximize();
            }
        }
        _ => {}
    }
}

/// Opens a link of the page in the user's browser: `https:` only, without credentials.
#[tauri::command]
pub fn open_external(app: AppHandle, url: Value) {
    if let Some(link) = url.as_str().filter(|link| is_external_link_allowed(link)) {
        let _ = open_link(&app, link);
    }
}

/// Opens an address in the user's browser. On Linux it runs `xdg-open` with the environment the
/// app was started from: from an AppImage, the child would otherwise load the AppImage's bundled
/// libraries and modules and fail (see `child_env.rs`).
fn open_link(app: &AppHandle, url: &str) -> Result<(), String> {
    #[cfg(target_os = "linux")]
    {
        let _ = app;
        let mut command = std::process::Command::new("xdg-open");
        command.arg(url);
        crate::child_env::clean(&mut command);
        let status = command
            .stdin(std::process::Stdio::null())
            .stdout(std::process::Stdio::null())
            .stderr(std::process::Stdio::null())
            .status()
            .map_err(|error| {
                if error.kind() == std::io::ErrorKind::NotFound {
                    "The `xdg-open` command was not found: install xdg-utils.".to_string()
                } else {
                    error.to_string()
                }
            })?;
        if status.success() {
            Ok(())
        } else {
            Err(format!(
                "xdg-open could not open {url} (exit status {}).",
                status.code().map_or("none".to_string(), |c| c.to_string())
            ))
        }
    }
    #[cfg(not(target_os = "linux"))]
    {
        app.opener()
            .open_url(url, None::<&str>)
            .map_err(|e| e.to_string())
    }
}

// --- Settings and themes ---

#[tauri::command]
pub fn get_settings(state: State<'_, AppState>) -> Value {
    to_json(&state.settings.view())
}

fn save_general(state: &AppState, request: &Value) -> Result<(), String> {
    let not_understood = || "The settings were not understood.".to_string();
    if let Some(paths) = request.get("localReposPaths") {
        let list = paths
            .as_array()
            .filter(|l| l.iter().all(Value::is_string))
            .ok_or_else(not_understood)?;
        let mut cleaned: Vec<String> = Vec::new();
        for path in list
            .iter()
            .filter_map(Value::as_str)
            .map(str::trim)
            .filter(|p| !p.is_empty())
        {
            if !cleaned.iter().any(|known| known == path) {
                cleaned.push(path.to_string());
            }
        }
        if cleaned.is_empty() {
            return Err("Give at least one local repositories path.".into());
        }
        if let Some(relative) = cleaned
            .iter()
            .find(|p| !is_absolute_path(&expand_path(p, &state.home)))
        {
            return Err(format!("“{relative}” is not an absolute path."));
        }
        state.settings.write(|s| s.local_repos_paths = cleaned)?;
    }
    let hours = request.get("updateCheckHours");
    if let Some(hours) = hours {
        let problem = validate_update_check_hours(hours);
        if !problem.is_empty() {
            return Err(format!("Not saved: {problem}"));
        }
        state
            .settings
            .write(|s| s.update_check_hours = hours.as_u64())?;
    }
    let config_path = request.get("configPath");
    if let Some(config_path) = config_path {
        let typed = config_path.as_str().ok_or_else(not_understood)?.trim();
        // The settings above are copied with the other files if the folder changes.
        if !typed.is_empty()
            && Path::new(&expand_path(typed, &state.home)) != state.location.current()
        {
            state.location.change(typed)?;
        }
    }
    // Another configuration folder may hold another frequency.
    if hours.is_some() || config_path.is_some() {
        state.schedule_update_checks();
    }
    Ok(())
}

#[tauri::command]
pub fn save_general_settings(state: State<'_, AppState>, request: Value) -> Value {
    outcome(save_general(&state, &request))
}

#[tauri::command]
pub fn set_color_theme(state: State<'_, AppState>, theme: Value) -> Value {
    let parsed = parse_theme_selection(&theme);
    let known = parsed.as_deref().is_some_and(|selection| {
        custom_theme_name_of(selection).is_none_or(|name| {
            state
                .themes
                .list()
                .iter()
                .any(|t| t["name"].as_str() == Some(name))
        })
    });
    match parsed.filter(|_| known) {
        Some(selection) => outcome(state.settings.write(|s| s.color_theme = selection)),
        None => fail("This theme does not exist."),
    }
}

#[tauri::command]
pub fn list_custom_themes(state: State<'_, AppState>) -> Value {
    Value::Array(state.themes.list())
}

#[tauri::command]
pub fn create_custom_theme(state: State<'_, AppState>, theme: Value) -> Value {
    outcome(state.themes.create(&theme))
}

#[tauri::command]
pub fn delete_custom_theme(state: State<'_, AppState>, name: Value) -> Value {
    let Some(name) = name.as_str() else {
        return fail("This theme does not exist.");
    };
    let result = state.themes.delete(name).and_then(|()| {
        if state.settings.read().color_theme == custom_theme_selection(name) {
            state
                .settings
                .write(|s| s.color_theme = DEFAULT_COLOR_THEME.into())?;
        }
        Ok(())
    });
    outcome(result)
}

// --- Repositories ---

#[tauri::command]
pub async fn get_repositories(state: State<'_, AppState>) -> Result<Value, String> {
    Ok(to_json(&state.decorated().await))
}

#[tauri::command]
pub async fn refresh_repositories(state: State<'_, AppState>) -> Result<Value, String> {
    if let Err(message) = state.rescan() {
        return Ok(fail(message));
    }
    Ok(json!({ "success": true, "inventory": to_json(&state.decorated().await) }))
}

/// What opens addresses and VS Code on the user's desktop.
struct DesktopActions {
    app: AppHandle,
}

impl ActionEnvironment for DesktopActions {
    fn open_url(&self, url: &str) -> Result<(), String> {
        open_link(&self.app, url)
    }

    fn open_workspace(&self, file: &Path) -> Result<(), String> {
        open_in_vscode(file)
    }

    fn open_folder(&self, folder: &Path) -> Result<(), String> {
        open_in_vscode(folder)
    }

    fn run_command(&self, command: &str, directory: &Path) -> Result<(), String> {
        run_shell_command(command, directory)
    }

    fn workspace_directory(&self) -> PathBuf {
        std::env::temp_dir().join("grepo").join("workspaces")
    }
}

/// Starts a command without waiting for it: detached from the app's input and output, and reaped
/// in the background so that it doesn't stay a zombie.
fn spawn_detached(mut command: std::process::Command) -> std::io::Result<()> {
    crate::child_env::clean(&mut command);
    command
        .stdin(std::process::Stdio::null())
        .stdout(std::process::Stdio::null())
        .stderr(std::process::Stdio::null());
    #[cfg(unix)]
    {
        use std::os::unix::process::CommandExt;
        command.process_group(0);
    }
    let mut child = command.spawn()?;
    std::thread::spawn(move || {
        let _ = child.wait();
    });
    Ok(())
}

/// Opens a workspace file or a folder in VS Code, through its `code` command.
fn open_in_vscode(target: &Path) -> Result<(), String> {
    #[cfg(windows)]
    let mut command = {
        use std::os::windows::process::CommandExt;
        let mut command = std::process::Command::new("cmd");
        command.args(["/C", "code"]).creation_flags(0x0800_0000);
        command
    };
    #[cfg(not(windows))]
    let mut command = std::process::Command::new("code");
    command.arg(target);
    match spawn_detached(command) {
        Ok(()) => Ok(()),
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => {
            Err("The `code` command was not found: install VS Code or add it to the PATH.".into())
        }
        Err(error) => Err(error.to_string()),
    }
}

/// Runs the command of a custom tool through the system's shell, in a folder.
fn run_shell_command(line: &str, directory: &Path) -> Result<(), String> {
    #[cfg(windows)]
    let mut command = {
        use std::os::windows::process::CommandExt;
        let mut command = std::process::Command::new("cmd");
        command.arg("/C").raw_arg(line).creation_flags(0x0800_0000);
        command
    };
    #[cfg(not(windows))]
    let mut command = {
        let mut command = std::process::Command::new("sh");
        command.arg("-c").arg(line);
        command
    };
    command.current_dir(directory);
    spawn_detached(command).map_err(|error| format!("The command couldn't be started: {error}"))
}

#[tauri::command]
pub fn run_repository_action(
    app: AppHandle,
    state: State<'_, AppState>,
    action: Value,
    paths: Value,
) -> Value {
    let (Some(choice), Some(paths)) = (parse_repository_action(&action), paths.as_array()) else {
        return json!([]);
    };
    let wanted: Vec<&str> = paths.iter().filter_map(Value::as_str).collect();
    let saved = state.repositories.read();
    let known: Vec<&crate::repositories::Repository> = saved
        .repositories
        .iter()
        .filter(|r| wanted.contains(&r.path.as_str()))
        .collect();
    let tools = state.tools.read();
    to_json(&run_action_on(
        &choice,
        &known,
        &tools,
        &DesktopActions { app },
    ))
}

// --- Presets, rules, views ---

#[tauri::command]
pub fn list_presets(state: State<'_, AppState>) -> Value {
    Value::Array(state.presets.list())
}

#[tauri::command]
pub fn save_preset(state: State<'_, AppState>, name: Value, filter: Value) -> Value {
    outcome(state.presets.save(&name, &filter))
}

#[tauri::command]
pub fn update_preset(state: State<'_, AppState>, name: Value, filter: Value) -> Value {
    outcome(state.presets.update(&name, &filter))
}

#[tauri::command]
pub fn delete_preset(state: State<'_, AppState>, name: Value) -> Value {
    outcome(state.presets.delete(&name))
}

#[tauri::command]
pub fn configure_preset(state: State<'_, AppState>, name: Value, change: Value) -> Value {
    outcome(state.presets.configure(&name, &change))
}

#[tauri::command]
pub fn move_preset(state: State<'_, AppState>, name: Value, offset: Value) -> Value {
    outcome(
        state
            .presets
            .move_by(&name, if offset == -1 { -1 } else { 1 }),
    )
}

#[tauri::command]
pub fn get_repo_rules(state: State<'_, AppState>) -> Value {
    to_json(&state.rules.read())
}

#[tauri::command]
pub fn save_repo_rules(state: State<'_, AppState>, rules: Value) -> Value {
    outcome(state.rules.write(&rules))
}

#[tauri::command]
pub fn get_tools(state: State<'_, AppState>) -> Value {
    to_json(&state.tools.read())
}

#[tauri::command]
pub async fn save_tools(state: State<'_, AppState>, tools: Value) -> Result<Value, String> {
    let saved = state.tools.write(&tools);
    if saved.is_ok() {
        // The icons are downloaded now, so that showing the buttons makes no request.
        let addresses: Vec<String> = state
            .tools
            .read()
            .custom
            .into_iter()
            .map(|tool| tool.icon)
            .filter(|icon| crate::rules::is_remote_image_url(icon))
            .collect();
        state.tool_icons.prefetch_urls(&addresses).await;
    }
    Ok(outcome(saved))
}

/// The icon of a custom tool as a data URL, shrunk and kept: an `https:` address is downloaded
/// once, a local file is read.
#[tauri::command]
pub async fn load_tool_icon(
    state: State<'_, AppState>,
    icon: Value,
) -> Result<Option<String>, String> {
    let Some(icon) = icon.as_str() else {
        return Ok(None);
    };
    Ok(if crate::rules::is_remote_image_url(icon) {
        state.tool_icons.fetch(icon).await
    } else {
        state.tool_icons.load(icon, false)
    })
}

#[tauri::command]
pub fn get_repo_views(state: State<'_, AppState>) -> Value {
    state.views.read()
}

#[tauri::command]
pub fn save_repo_views(state: State<'_, AppState>, views: Value) -> Value {
    outcome(state.views.write(&views))
}

// --- Images ---

#[tauri::command]
pub async fn pick_image(app: AppHandle, window: WebviewWindow) -> Option<String> {
    app.dialog()
        .file()
        .set_title("Choose an image")
        .set_parent(&window)
        .add_filter("Images", &["png", "jpg", "jpeg", "gif", "webp", "svg"])
        .blocking_pick_file()
        .and_then(|file| file.into_path().ok())
        .map(|path| path.to_string_lossy().into_owned())
}

#[tauri::command]
pub async fn load_image(
    state: State<'_, AppState>,
    path: Value,
    remote: Value,
) -> Result<Option<String>, String> {
    let Some(path) = path.as_str() else {
        return Ok(None);
    };
    Ok(if remote == true {
        state.images.fetch(path).await
    } else {
        state.images.load(path, false)
    })
}

#[tauri::command]
pub async fn reload_image(
    state: State<'_, AppState>,
    url: Value,
) -> Result<Option<String>, String> {
    match url.as_str() {
        Some(url) => Ok(state.images.reload(url).await),
        None => Ok(None),
    }
}

// --- Export and import ---

fn message_of(error: impl std::fmt::Display) -> Value {
    json!({ "status": "error", "message": error.to_string() })
}

#[tauri::command]
pub async fn export_settings(
    app: AppHandle,
    window: WebviewWindow,
    state: State<'_, AppState>,
    options: Value,
) -> Result<Value, String> {
    // The time of the export is in the file's name; the same time is the file's `exportedAt`.
    let (local, utc) = (Local::now(), Utc::now());
    let chosen = app
        .dialog()
        .file()
        .set_title("Export the settings")
        .set_parent(&window)
        .set_directory(&state.home)
        .set_file_name(export_file_name(local))
        .add_filter("JSON", &["json"])
        .blocking_save_file()
        .and_then(|file| file.into_path().ok());
    let Some(path) = chosen else {
        return Ok(json!({ "status": "cancelled" }));
    };
    // Local paths are included unless the page says `false`; custom themes only if it says `true`.
    let include_local_paths = options.get("includeLocalPaths") != Some(&json!(false));
    let include_custom_themes = options.get("includeCustomThemes") == Some(&json!(true));
    let file = state
        .exchange
        .export(utc, include_local_paths, include_custom_themes);
    let written = serde_json::to_string_pretty(&file)
        .map_err(|e| e.to_string())
        .and_then(|text| std::fs::write(&path, format!("{text}\n")).map_err(|e| e.to_string()));
    if let Err(error) = written {
        return Ok(message_of(error));
    }
    let data = parse_export_file(&file, &state.home).map_err(|e| e.to_string())?;
    Ok(json!({ "status": "done", "path": path.to_string_lossy(), "summary": summarize(&data) }))
}

#[tauri::command]
pub async fn preview_import(
    app: AppHandle,
    window: WebviewWindow,
    state: State<'_, AppState>,
) -> Result<Value, String> {
    if let Ok(mut pending) = state.pending_import.lock() {
        *pending = None;
    }
    let chosen = app
        .dialog()
        .file()
        .set_title("Import settings")
        .set_parent(&window)
        .add_filter("JSON", &["json"])
        .blocking_pick_file()
        .and_then(|file| file.into_path().ok());
    let Some(path) = chosen else {
        return Ok(json!({ "status": "cancelled" }));
    };
    let too_big = std::fs::metadata(&path).map_err(|e| e.to_string())?.len() > MAX_IMPORT_BYTES;
    if too_big {
        return Ok(message_of("This file is too big to be a settings file."));
    }
    let json: Value = match std::fs::read_to_string(&path)
        .ok()
        .and_then(|text| serde_json::from_str(&text).ok())
    {
        Some(json) => json,
        None => return Ok(message_of("This file is not valid JSON.")),
    };
    match parse_export_file(&json, &state.home) {
        Err(message) => Ok(message_of(message)),
        Ok(data) => {
            let summary = summarize(&data);
            if let Ok(mut pending) = state.pending_import.lock() {
                *pending = Some(data);
            }
            Ok(json!({ "status": "ready", "path": path.to_string_lossy(), "summary": summary }))
        }
    }
}

#[tauri::command]
pub fn apply_import(state: State<'_, AppState>) -> Value {
    let Some(data) = state
        .pending_import
        .lock()
        .ok()
        .and_then(|mut pending| pending.take())
    else {
        return message_of("Choose a settings file first.");
    };
    match state.exchange.apply(&data) {
        Ok(()) => json!({ "status": "done", "path": "", "summary": summarize(&data) }),
        Err(message) => message_of(message),
    }
}

// --- Git profiles ---

fn failure(error: &GithubApiError) -> Value {
    fail(&error.message)
}

/// The services of a profile the page named (untrusted), or the answer saying there is none.
fn profile_of(state: &AppState, profile: &Value) -> Result<Arc<ProfileServices>, Value> {
    state
        .profiles
        .get(profile)
        .ok_or_else(|| fail("This git profile doesn't exist (anymore)."))
}

/// What the page knows of a profile.
fn profile_json(services: &ProfileServices) -> Value {
    json!({
        "id": services.profile.id,
        "service": services.profile.service,
        "name": services.profile.name,
        "host": services.profile.host,
        "login": services.auth.state(),
    })
}

#[tauri::command]
pub fn list_git_profiles(state: State<'_, AppState>) -> Value {
    Value::Array(
        state
            .profiles
            .all()
            .iter()
            .map(|services| profile_json(services))
            .collect(),
    )
}

#[tauri::command]
pub fn add_git_profile(
    state: State<'_, AppState>,
    service: Value,
    name: Value,
    host: Value,
) -> Value {
    match state.profiles.add(&service, &name, &host) {
        Ok(profile) => {
            let services = state.profiles.get(&Value::String(profile.id));
            json!({ "success": true, "profile": services.map(|s| profile_json(&s)) })
        }
        Err(message) => fail(message),
    }
}

#[tauri::command]
pub fn delete_git_profile(state: State<'_, AppState>, profile: Value) -> Value {
    outcome(state.profiles.delete(&profile))
}

#[tauri::command]
pub fn get_git_login(state: State<'_, AppState>, profile: Value) -> Value {
    match profile_of(&state, &profile) {
        Ok(services) => to_json(&services.auth.state()),
        Err(_) => to_json(&crate::git_auth::GitLoginState::logged_out()),
    }
}

#[tauri::command]
pub async fn login_to_git(
    state: State<'_, AppState>,
    profile: Value,
    token: Value,
) -> Result<Value, String> {
    let services = match profile_of(&state, &profile) {
        Ok(services) => services,
        Err(answer) => return Ok(answer),
    };
    let result = services.auth.login(token.as_str().unwrap_or("")).await;
    Ok(match result {
        Ok(login) => {
            // With an automatic refresh set, the saved pull requests are brought up to date at once.
            if services
                .pull_request_settings
                .read()
                .refresh_minutes
                .is_some()
            {
                let refresher = services.refresher.clone();
                tauri::async_runtime::spawn(async move {
                    refresher.refresh().await;
                });
            }
            json!({ "success": true, "state": login })
        }
        Err(message) => fail(message),
    })
}

#[tauri::command]
pub fn logout_from_git(state: State<'_, AppState>, profile: Value) {
    if let Ok(services) = profile_of(&state, &profile) {
        services.log_out();
    }
}

/// Lists found pull requests the way the pages show them, marked with their profile.
async fn list_pull_requests(
    state: &AppState,
    found: &[crate::repositories::FoundPullRequest],
    profile_id: &str,
) -> Vec<crate::repositories::ListedPullRequest> {
    let local = state.decorated().await.repositories;
    let mut listed = decorate_pull_requests(found, &local, &state.rules.read(), &state.images);
    for pull_request in &mut listed {
        pull_request.profile = profile_id.to_string();
    }
    listed
}

/// The pull requests the last background fetches saved: those of a profile, or, without one,
/// those of every profile together.
#[tauri::command]
pub async fn get_saved_pull_requests(
    state: State<'_, AppState>,
    profile: Value,
) -> Result<Value, String> {
    if profile.is_null() {
        let mut listed = Vec::new();
        let (mut total, mut searched_at) = (0, String::new());
        for services in state.profiles.all() {
            let saved = services.pull_requests.read();
            total += saved.total;
            searched_at = searched_at.max(saved.searched_at.clone());
            listed.extend(
                list_pull_requests(&state, &saved.pull_requests, &services.profile.id).await,
            );
        }
        return Ok(json!({
            "query": "", "searchedAt": searched_at, "total": total, "pullRequests": listed
        }));
    }
    let services = match profile_of(&state, &profile) {
        Ok(services) => services,
        Err(answer) => return Ok(answer),
    };
    let saved = services.pull_requests.read();
    let listed = list_pull_requests(&state, &saved.pull_requests, &services.profile.id).await;
    Ok(json!({
        "query": saved.query, "searchedAt": saved.searched_at, "total": saved.total,
        "pullRequests": listed
    }))
}

#[tauri::command]
pub async fn search_pull_requests(
    state: State<'_, AppState>,
    profile: Value,
    query: Value,
) -> Result<Value, String> {
    let services = match profile_of(&state, &profile) {
        Ok(services) => services,
        Err(answer) => return Ok(answer),
    };
    if services.profile.service != crate::git_profiles::GitService::Github {
        return Ok(fail(format!(
            "Searching the pull requests of {} is not supported yet.",
            services.profile.service.label()
        )));
    }
    let Some(query) = parse_query(&query) else {
        return Ok(fail("Type a search query (500 characters at most)."));
    };
    if !services.auth.state().logged_in {
        return Ok(fail("You are not logged in to GitHub."));
    }
    match services.github_api().search_pull_requests(&query).await {
        Err(error) => Ok(failure(&error)),
        Ok((found, total)) => {
            let listed = list_pull_requests(&state, &found, &services.profile.id).await;
            Ok(json!({ "success": true, "total": total, "pullRequests": listed }))
        }
    }
}

#[tauri::command]
pub fn get_pull_request_settings(state: State<'_, AppState>, profile: Value) -> Value {
    match profile_of(&state, &profile) {
        Ok(services) => json!({
            "settings": services.pull_request_settings.read(),
            "status": services.refresher.status()
        }),
        Err(answer) => answer,
    }
}

#[tauri::command]
pub fn save_pull_request_settings(
    state: State<'_, AppState>,
    profile: Value,
    settings: Value,
) -> Value {
    let services = match profile_of(&state, &profile) {
        Ok(services) => services,
        Err(answer) => return answer,
    };
    let result = services.pull_request_settings.write(&settings);
    if result.is_ok() {
        services.refresher.reschedule();
    }
    outcome(result)
}

#[tauri::command]
pub async fn refresh_pull_requests(
    state: State<'_, AppState>,
    profile: Value,
) -> Result<Value, String> {
    match profile_of(&state, &profile) {
        Ok(services) => Ok(to_json(&services.refresher.refresh().await)),
        Err(answer) => Ok(answer),
    }
}

#[tauri::command]
pub fn get_git_orgs(state: State<'_, AppState>, profile: Value) -> Value {
    match profile_of(&state, &profile) {
        Ok(services) => json!({ "success": true, "view": services.orgs.read() }),
        Err(answer) => answer,
    }
}

#[tauri::command]
pub async fn inspect_git_orgs(state: State<'_, AppState>, profile: Value) -> Result<Value, String> {
    let services = match profile_of(&state, &profile) {
        Ok(services) => services,
        Err(answer) => return Ok(answer),
    };
    if services.profile.service != crate::git_profiles::GitService::Github {
        return Ok(fail(format!(
            "The organizations of {} can't be fetched yet.",
            services.profile.service.label()
        )));
    }
    Ok(match inspect_account(&services.github_api()).await {
        Err(error) => failure(&error),
        Ok(inspection) => match services.orgs.save_inspection(inspection) {
            Ok(view) => json!({ "success": true, "view": view }),
            Err(message) => fail(message),
        },
    })
}

#[tauri::command]
pub fn set_git_selection(state: State<'_, AppState>, profile: Value, selection: Value) -> Value {
    match profile_of(&state, &profile) {
        Ok(services) => outcome(services.orgs.save_selection(&selection)),
        Err(answer) => answer,
    }
}

#[tauri::command]
pub fn get_git_repositories(state: State<'_, AppState>, profile: Value) -> Value {
    let services = match profile_of(&state, &profile) {
        Ok(services) => services,
        Err(answer) => return answer,
    };
    let saved = services.repositories.read();
    json!({
        "success": true,
        // The local repositories may have changed since the inspection.
        "repositories": mark_local(&saved.repositories, &state.repositories.read().repositories, &has_git_entry),
        "inspectedAt": saved.inspected_at
    })
}

#[tauri::command]
pub async fn inspect_git_repositories(
    state: State<'_, AppState>,
    profile: Value,
) -> Result<Value, String> {
    let services = match profile_of(&state, &profile) {
        Ok(services) => services,
        Err(answer) => return Ok(answer),
    };
    if services.profile.service != crate::git_profiles::GitService::Github {
        return Ok(fail(format!(
            "The repositories of {} can't be fetched yet.",
            services.profile.service.label()
        )));
    }
    let view = services.orgs.read();
    let Some(inspection) = &view.inspection else {
        return Ok(fail("Inspect the organizations and teams first."));
    };
    let teams = enabled_teams(inspection, &view.selection);
    let include_personal = view.selection.include_personal;
    if teams.is_empty() && !include_personal {
        return Ok(fail(
            "No team is enabled, and the personal repositories are not included.",
        ));
    }
    // The local repositories are read again, so a repository cloned meanwhile shows as cloned.
    // On failure, the last inspection's repositories are used.
    let _ = state.rescan();
    let local = state.repositories.read().repositories;
    Ok(
        match inspect_repositories(&services.github_api(), &teams, include_personal, &local).await {
            Err(error) => failure(&error),
            Ok(found) => {
                let saved = SavedRepositories {
                    repositories: found,
                    inspected_at: Utc::now().to_rfc3339_opts(SecondsFormat::Millis, true),
                };
                match services.repositories.write(&saved) {
                    Ok(()) => {
                        json!({ "success": true, "repositories": saved.repositories, "inspectedAt": saved.inspected_at })
                    }
                    Err(message) => fail(message),
                }
            }
        },
    )
}

#[tauri::command]
pub async fn clone_git_repository(
    state: State<'_, AppState>,
    profile: Value,
    org: Value,
    name: Value,
    target_path: Value,
) -> Result<Value, String> {
    let services = match profile_of(&state, &profile) {
        Ok(services) => services,
        Err(answer) => return Ok(answer),
    };
    let typed = target_path.as_str().map_or("", str::trim);
    let default_path = state.settings.read().local_repos_paths[0].clone();
    let folder = expand_path(
        if typed.is_empty() {
            &default_path
        } else {
            typed
        },
        &state.home,
    );
    Ok(
        match clone_repository(&org, &name, &folder, &state.run_git).await {
            Err(message) => fail(message),
            Ok(path) => {
                // The next inspection will find it if this fails.
                let _ = state.rescan();
                // Remembered even when the folder is outside the local repositories paths.
                let mut saved = services.repositories.read();
                let full = format!(
                    "{}/{}",
                    org.as_str().unwrap_or(""),
                    name.as_str().unwrap_or("")
                )
                .to_lowercase();
                for repository in saved
                    .repositories
                    .iter_mut()
                    .filter(|r| r.full_name.to_lowercase() == full)
                {
                    repository.status = "cloned".into();
                    repository.local_path = path.clone();
                }
                let _ = services.repositories.write(&saved);
                json!({ "success": true, "path": path })
            }
        },
    )
}

// --- Updates ---

#[tauri::command]
pub async fn check_for_update(state: State<'_, AppState>) -> Result<Value, String> {
    Ok(to_json(&state.updates.check().await))
}

#[tauri::command]
pub fn get_available_update(state: State<'_, AppState>) -> Value {
    to_json(&state.updates.available())
}

/// The notes of the releases from this version to the newer one, to read before updating.
#[tauri::command]
pub async fn get_update_changelog(state: State<'_, AppState>) -> Result<Value, String> {
    state.updates.changelog().await.map(|notes| to_json(&notes))
}

/// Downloads the newer release, installs it and restarts the app; it only answers when it could
/// not (see `updates.rs`), and tells the download's progress with `update:progress`.
#[tauri::command]
pub async fn install_update(app: AppHandle, state: State<'_, AppState>) -> Result<Value, String> {
    if !state.updates.can_install() {
        return Ok(fail("This build cannot update itself."));
    }
    let announcer = app.clone();
    match crate::updates::install(&app, move |percent| {
        let _ = announcer.emit("update:progress", percent);
    })
    .await
    {
        Ok(()) => app.restart(),
        Err(message) => Ok(fail(&message)),
    }
}

/// Shows a notification of new pull requests, which opens the Repos page on their repositories.
pub fn notify_new_pull_requests(
    app: &AppHandle,
    pull_requests: &[crate::repositories::FoundPullRequest],
) {
    use crate::github_data::{notification_of, repositories_route, repository_keys};
    let (title, body) = notification_of(pull_requests);
    desktop::notify(
        app,
        &title,
        &body,
        repositories_route(&repository_keys(pull_requests)),
    );
}

/// The git runner the app uses.
pub fn default_git() -> GitRunner {
    run_git()
}
