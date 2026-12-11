//! Where the local configuration lives, and the application's settings (`settings.json`).
//!
//! By default the configuration folder is `~/.config/grepo`; the user can choose another in
//! Settings. That choice can't be saved inside the folder it moves, so it is kept in a small
//! pointer file, `location.json`, in the default folder.

use crate::json_file::{read_json, write_json};
use crate::themes::is_included_theme;
use serde::Serialize;
use serde_json::{json, Value};
use std::fs;
use std::path::{Path, PathBuf};

/// The files of the configuration folder, copied when the folder changes (with the files of the
/// git profiles other than the first, which start with `git-`).
pub const CONFIG_FILES: [&str; 13] = [
    "settings.json",
    "repositories.json",
    "presets.json",
    "repo-rules.json",
    "repo-views.json",
    "tools.json",
    "git-profiles.json",
    "custom-themes.json",
    "github-auth.json",
    "github-orgs.json",
    "github-repositories.json",
    "github-pull-requests.json",
    "github-pull-request-settings.json",
];

/// The theme a first start shows.
pub const DEFAULT_COLOR_THEME: &str = "catppuccin-mocha";
/// How often new releases are looked for when never set (hours).
pub const DEFAULT_UPDATE_CHECK_HOURS: u64 = 12;
const UPDATE_CHECK_HOURS_RANGE: (u64, u64) = (1, 168);
const CUSTOM_THEME_PREFIX: &str = "custom:";

/// Tells whether a path is absolute, on any system: POSIX (`/home/me`), Windows with a drive
/// (`C:\Sites\repo`, `C:/Sites/repo`) or a network share (`\\server\share`).
pub fn is_absolute_path(path: &str) -> bool {
    let bytes = path.as_bytes();
    path.starts_with('/')
        || path.starts_with("\\\\")
        || (bytes.len() >= 3
            && bytes[0].is_ascii_alphabetic()
            && bytes[1] == b':'
            && (bytes[2] == b'\\' || bytes[2] == b'/'))
}

/// Expands a path typed by the user: `~`, `$HOME` and `${HOME}` stand for the home folder.
pub fn expand_path(path: &str, home: &str) -> String {
    let trimmed = path.trim();
    let mut text = trimmed.to_string();
    if let Some(rest) = text.strip_prefix('~') {
        if rest.is_empty() || rest.starts_with('/') || rest.starts_with('\\') {
            text = format!("{home}{rest}");
        }
    }
    let text = text.replace("${HOME}", home);
    replace_home_variable(&text, home)
}

/// Replaces `$HOME` when it isn't followed by a word character.
fn replace_home_variable(text: &str, home: &str) -> String {
    let mut out = String::new();
    let mut rest = text;
    while let Some(index) = rest.find("$HOME") {
        out.push_str(&rest[..index]);
        let after = &rest[index + 5..];
        if after
            .chars()
            .next()
            .is_some_and(|c| c.is_alphanumeric() || c == '_')
        {
            out.push_str("$HOME");
        } else {
            out.push_str(home);
        }
        rest = after;
    }
    out.push_str(rest);
    out
}

/// Reads a theme selection (an included theme, or `custom:<name>`); whether a custom theme of
/// that name exists isn't checked.
pub fn parse_theme_selection(value: &Value) -> Option<String> {
    let text = value.as_str()?;
    if let Some(name) = text.strip_prefix(CUSTOM_THEME_PREFIX) {
        return (!name.is_empty()).then(|| text.to_string());
    }
    is_included_theme(text).then(|| text.to_string())
}

/// The name of the custom theme a selection designates, `None` for an included one.
pub fn custom_theme_name_of(selection: &str) -> Option<&str> {
    selection.strip_prefix(CUSTOM_THEME_PREFIX)
}

/// The selection of a custom theme.
pub fn custom_theme_selection(name: &str) -> String {
    format!("{CUSTOM_THEME_PREFIX}{name}")
}

/// Checks a frequency of the release checks before it is saved; empty when it is valid.
pub fn validate_update_check_hours(hours: &Value) -> String {
    let (min, max) = UPDATE_CHECK_HOURS_RANGE;
    let valid = hours.is_null()
        || hours
            .as_f64()
            .is_some_and(|h| h.fract() == 0.0 && h >= min as f64 && h <= max as f64);
    if valid {
        String::new()
    } else {
        format!("the frequency is a whole number of hours from {min} to {max}, or empty.")
    }
}

/// Where the configuration lives.
#[derive(Clone)]
pub struct ConfigLocation {
    home: String,
    pub default_dir: PathBuf,
    /// What every file name starts with: a git profile keeps its files beside the others, under
    /// names of its own.
    prefix: String,
}

impl ConfigLocation {
    /// `default_dir` is the folder used when the user didn't choose one.
    pub fn new(home: &str, default_dir: PathBuf) -> Self {
        Self {
            home: home.to_string(),
            default_dir,
            prefix: String::new(),
        }
    }

    /// The same location, with every file name starting with `prefix`.
    pub fn with_prefix(&self, prefix: &str) -> Self {
        Self {
            prefix: prefix.to_string(),
            ..self.clone()
        }
    }

    fn pointer_file(&self) -> PathBuf {
        self.default_dir.join("location.json")
    }

    /// The configuration folder in use.
    pub fn current(&self) -> PathBuf {
        let saved = read_json(&self.pointer_file()).and_then(|v| {
            v.get("configPath")
                .and_then(Value::as_str)
                .map(str::to_string)
        });
        match saved {
            Some(path) if !path.trim().is_empty() => PathBuf::from(path),
            _ => self.default_dir.clone(),
        }
    }

    /// The path of a file of the configuration folder.
    pub fn file(&self, name: &str) -> PathBuf {
        self.current().join(format!("{}{name}", self.prefix))
    }

    /// Moves the configuration to another folder: creates it and copies the files the new
    /// folder doesn't have yet, without overwriting what it already holds.
    pub fn change(&self, path: &str) -> Result<(), String> {
        let target = expand_path(path, &self.home);
        if !is_absolute_path(&target) {
            return Err("The configuration path must be absolute.".into());
        }
        let target = PathBuf::from(target);
        let source = self.current();
        fs::create_dir_all(&target).map_err(|e| e.to_string())?;
        if target != source {
            let profile_files = fs::read_dir(&source)
                .into_iter()
                .flatten()
                .flatten()
                .filter_map(|entry| entry.file_name().into_string().ok())
                .filter(|name| name.starts_with("git-") && name.ends_with(".json"));
            let names = CONFIG_FILES
                .iter()
                .map(|name| name.to_string())
                .chain(profile_files);
            for name in names {
                let (from, to) = (source.join(&name), target.join(&name));
                if from.exists() && !to.exists() {
                    fs::copy(&from, &to).map_err(|e| e.to_string())?;
                }
            }
        }
        if target == self.default_dir {
            write_json(&self.pointer_file(), &json!({}), 0o644)
        } else {
            write_json(
                &self.pointer_file(),
                &json!({ "configPath": target }),
                0o644,
            )
        }
    }
}

/// The settings the user edits.
#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AppSettings {
    pub color_theme: String,
    pub local_repos_paths: Vec<String>,
    pub update_check_hours: Option<u64>,
}

/// What the settings page shows: the settings, and where the configuration lives.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AppSettingsView {
    #[serde(flatten)]
    pub settings: AppSettings,
    pub config_path: String,
    pub default_config_path: String,
    pub default_local_repos_path: String,
    pub expanded_local_repos_paths: Vec<String>,
}

/// Reads and writes `settings.json`.
#[derive(Clone)]
pub struct SettingsStore {
    location: ConfigLocation,
    home: String,
}

impl SettingsStore {
    pub fn new(location: ConfigLocation, home: &str) -> Self {
        Self {
            location,
            home: home.to_string(),
        }
    }

    /// The saved settings, defaults filling what was never saved.
    pub fn read(&self) -> AppSettings {
        let raw = read_json(&self.location.file("settings.json")).unwrap_or(json!({}));
        AppSettings {
            color_theme: parse_theme_selection(&raw["colorTheme"])
                .unwrap_or_else(|| DEFAULT_COLOR_THEME.to_string()),
            local_repos_paths: self.read_paths(&raw),
            // A saved `null` means never; anything never saved or not understood is the default.
            update_check_hours: match raw.get("updateCheckHours") {
                Some(Value::Null) => None,
                Some(hours) if validate_update_check_hours(hours).is_empty() => {
                    hours.as_f64().map(|h| h as u64)
                }
                _ => Some(DEFAULT_UPDATE_CHECK_HOURS),
            },
        }
    }

    /// A file written before several paths were allowed holds one, `localReposPath`.
    fn read_paths(&self, raw: &Value) -> Vec<String> {
        let saved: Vec<&Value> = match (&raw["localReposPaths"], &raw["localReposPath"]) {
            (Value::Array(list), _) => list.iter().collect(),
            (_, single @ Value::String(_)) => vec![single],
            _ => vec![],
        };
        let mut paths: Vec<String> = Vec::new();
        for path in saved.iter().filter_map(|v| v.as_str()).map(str::trim) {
            if !path.is_empty() && !paths.iter().any(|p| p == path) {
                paths.push(path.to_string());
            }
        }
        if paths.is_empty() {
            paths.push(self.home.clone());
        }
        paths
    }

    /// The settings with where the configuration lives, as the settings page shows them.
    pub fn view(&self) -> AppSettingsView {
        AppSettingsView {
            settings: self.read(),
            config_path: self.location.current().to_string_lossy().into_owned(),
            default_config_path: self.location.default_dir.to_string_lossy().into_owned(),
            default_local_repos_path: self.home.clone(),
            expanded_local_repos_paths: self.expanded_local_repos_paths(),
        }
    }

    /// Saves some of the settings, keeping the others.
    pub fn write(&self, change: impl FnOnce(&mut AppSettings)) -> Result<(), String> {
        let mut settings = self.read();
        change(&mut settings);
        write_json(
            &self.location.file("settings.json"),
            &serde_json::to_value(settings).map_err(|e| e.to_string())?,
            0o644,
        )
    }

    /// The local repositories paths with the home folder written out.
    pub fn expanded_local_repos_paths(&self) -> Vec<String> {
        self.read()
            .local_repos_paths
            .iter()
            .map(|p| expand_path(p, &self.home))
            .collect()
    }
}

/// A path as text.
pub fn path_text(path: &Path) -> String {
    path.to_string_lossy().into_owned()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn setup() -> (tempfile::TempDir, ConfigLocation, SettingsStore) {
        let dir = tempfile::tempdir().unwrap();
        let location = ConfigLocation::new("/home/me", dir.path().join("default"));
        let store = SettingsStore::new(location.clone(), "/home/me");
        (dir, location, store)
    }

    #[test]
    fn tells_absolute_paths_on_any_system() {
        assert!(is_absolute_path("/home/me"));
        assert!(is_absolute_path("C:\\Sites\\repo"));
        assert!(is_absolute_path("c:/Sites"));
        assert!(is_absolute_path("\\\\server\\share"));
        assert!(!is_absolute_path("relative/dir"));
        assert!(!is_absolute_path("C:repo"));
    }

    #[test]
    fn expands_the_home_folder() {
        assert_eq!(expand_path(" ~/code ", "/h"), "/h/code");
        assert_eq!(expand_path("~", "/h"), "/h");
        assert_eq!(expand_path("~other", "/h"), "~other");
        assert_eq!(expand_path("${HOME}/a/$HOME/b", "/h"), "/h/a//h/b");
        assert_eq!(expand_path("$HOMEWORK", "/h"), "$HOMEWORK");
    }

    #[test]
    fn a_first_start_has_the_defaults() {
        let (_dir, _location, store) = setup();
        let settings = store.read();
        assert_eq!(settings.color_theme, "catppuccin-mocha");
        assert_eq!(settings.local_repos_paths, vec!["/home/me"]);
        assert_eq!(settings.update_check_hours, Some(12));
    }

    #[test]
    fn saves_and_keeps_the_other_settings() {
        let (_dir, _location, store) = setup();
        store
            .write(|s| s.local_repos_paths = vec!["/a".into(), "/b".into()])
            .unwrap();
        store.write(|s| s.update_check_hours = None).unwrap();
        let settings = store.read();
        assert_eq!(settings.local_repos_paths, vec!["/a", "/b"]);
        assert_eq!(settings.update_check_hours, None);
    }

    #[test]
    fn reads_the_former_single_path() {
        let (_dir, location, store) = setup();
        write_json(
            &location.file("settings.json"),
            &json!({"localReposPath": " /old "}),
            0o644,
        )
        .unwrap();
        assert_eq!(store.read().local_repos_paths, vec!["/old"]);
    }

    #[test]
    fn an_unknown_theme_or_frequency_is_the_default() {
        let (_dir, location, store) = setup();
        write_json(
            &location.file("settings.json"),
            &json!({"colorTheme": "sepia", "updateCheckHours": 500}),
            0o644,
        )
        .unwrap();
        let settings = store.read();
        assert_eq!(settings.color_theme, DEFAULT_COLOR_THEME);
        assert_eq!(settings.update_check_hours, Some(12));
    }

    #[test]
    fn reads_theme_selections() {
        assert_eq!(
            parse_theme_selection(&json!("nord-frost")).as_deref(),
            Some("nord-frost")
        );
        assert_eq!(
            parse_theme_selection(&json!("custom:Mine")).as_deref(),
            Some("custom:Mine")
        );
        assert_eq!(parse_theme_selection(&json!("custom:")), None);
        assert_eq!(parse_theme_selection(&json!(3)), None);
    }

    #[test]
    fn validates_the_update_frequency() {
        assert_eq!(validate_update_check_hours(&json!(null)), "");
        assert_eq!(validate_update_check_hours(&json!(24)), "");
        assert_ne!(validate_update_check_hours(&json!(0)), "");
        assert_ne!(validate_update_check_hours(&json!(1.5)), "");
        assert_ne!(validate_update_check_hours(&json!("3")), "");
    }

    #[test]
    fn changing_the_folder_copies_the_files_without_overwriting() {
        let (dir, location, _store) = setup();
        write_json(&location.file("settings.json"), &json!({"a": 1}), 0o644).unwrap();
        write_json(&location.file("presets.json"), &json!([]), 0o644).unwrap();
        let target = dir.path().join("elsewhere");
        fs::create_dir_all(&target).unwrap();
        fs::write(target.join("presets.json"), "[1]").unwrap();
        location.change(target.to_str().unwrap()).unwrap();
        assert_eq!(location.current(), target);
        assert!(target.join("settings.json").exists());
        assert_eq!(
            fs::read_to_string(target.join("presets.json")).unwrap(),
            "[1]"
        );
        location
            .change(location.default_dir.to_str().unwrap())
            .unwrap();
        assert_eq!(location.current(), location.default_dir);
    }

    #[test]
    fn prefixes_the_files_of_a_profile_and_copies_them_with_the_folder() {
        let (dir, location, _store) = setup();
        let profile = location.with_prefix("git-ab12-");
        assert_eq!(
            profile.file("orgs.json"),
            location.current().join("git-ab12-orgs.json")
        );
        write_json(&profile.file("orgs.json"), &json!({"a": 1}), 0o644).unwrap();
        let target = dir.path().join("moved");
        location.change(target.to_str().unwrap()).unwrap();
        assert!(target.join("git-ab12-orgs.json").exists());
    }

    #[test]
    fn refuses_a_relative_configuration_path() {
        let (_dir, location, _store) = setup();
        assert!(location.change("relative").is_err());
    }
}
