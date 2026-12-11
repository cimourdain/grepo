//! The tools of Settings → Tools (`tools.json`): what the repositories' and pull requests' buttons
//! open them with. VS Code is supported by the app (it can be disabled, and tells how several
//! repositories are opened); the user can define custom tools, each running a command on a
//! repository. Before the first save, VS Code is enabled and there is no custom tool.

use crate::config::ConfigLocation;
use crate::json_file::{read_json, write_typed};
use serde::{Deserialize, Serialize};
use serde_json::Value;

/// The longest name of a custom tool.
pub const TOOL_NAME_MAX_LENGTH: usize = 40;

/// How VS Code opens several repositories.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum WorkspaceMode {
    /// Each repository in its own window, with one command per repository.
    Never,
    /// One window with a workspace for several repositories, a plain window for a single one.
    #[default]
    Multiple,
    /// Always a workspace, even for a single repository.
    Always,
}

/// The settings of the supported VS Code tool.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct VsCodeTool {
    pub enabled: bool,
    pub workspace_mode: WorkspaceMode,
}

impl Default for VsCodeTool {
    fn default() -> Self {
        Self {
            enabled: true,
            workspace_mode: WorkspaceMode::default(),
        }
    }
}

/// A tool the user defined: a command run on a repository.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct CustomTool {
    /// Its unique identifier (the action of its buttons is `tool:<id>`).
    pub id: String,
    pub name: String,
    /// An image address (`https:`) or a local file path; empty for none.
    pub icon: String,
    /// The command, with the placeholders `{path}`, `{name}` and `{org}`.
    pub command: String,
}

/// The tools of the app.
#[derive(Clone, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct Tools {
    pub vscode: VsCodeTool,
    pub custom: Vec<CustomTool>,
}

impl Tools {
    /// Finds a custom tool.
    pub fn custom_tool(&self, id: &str) -> Option<&CustomTool> {
        self.custom.iter().find(|tool| tool.id == id)
    }
}

fn text_of(value: &Value, key: &str) -> String {
    value
        .get(key)
        .and_then(Value::as_str)
        .unwrap_or("")
        .trim()
        .to_string()
}

/// Normalizes tools read from a file or sent by the page: what is wrong is dropped or defaulted.
pub fn parse_tools(value: &Value) -> Tools {
    let vscode = value.get("vscode").unwrap_or(&Value::Null);
    let workspace_mode = match vscode.get("workspaceMode").and_then(Value::as_str) {
        Some("never") => WorkspaceMode::Never,
        Some("always") => WorkspaceMode::Always,
        _ => WorkspaceMode::Multiple,
    };
    let mut custom: Vec<CustomTool> = Vec::new();
    for item in value
        .get("custom")
        .and_then(Value::as_array)
        .into_iter()
        .flatten()
    {
        let id = text_of(item, "id");
        if id.is_empty() || custom.iter().any(|tool| tool.id == id) {
            continue;
        }
        custom.push(CustomTool {
            id,
            name: text_of(item, "name")
                .chars()
                .take(TOOL_NAME_MAX_LENGTH)
                .collect(),
            icon: text_of(item, "icon"),
            // The command is kept as typed, only its ends are trimmed.
            command: text_of(item, "command"),
        });
    }
    Tools {
        vscode: VsCodeTool {
            enabled: vscode.get("enabled") != Some(&Value::Bool(false)),
            workspace_mode,
        },
        custom,
    }
}

/// Checks tools before they are saved; empty when they are valid.
pub fn validate_tools(tools: &Tools) -> String {
    let mut names: Vec<String> = vec!["vs code".into(), "vscode".into()];
    for tool in &tools.custom {
        if tool.name.is_empty() {
            return "Every custom tool needs a name.".into();
        }
        if tool.command.is_empty() {
            return format!("The tool “{}” needs a command.", tool.name);
        }
        if tool.icon.contains("://") && !crate::rules::is_remote_image_url(&tool.icon) {
            return format!(
                "The icon of “{}” must be an https:// address or a file.",
                tool.name
            );
        }
        let key = tool.name.to_lowercase();
        if names.contains(&key) {
            return format!("Two tools are named “{}”.", tool.name);
        }
        names.push(key);
    }
    String::new()
}

/// Reads and writes `tools.json`.
#[derive(Clone)]
pub struct ToolsStore {
    location: ConfigLocation,
}

impl ToolsStore {
    pub fn new(location: ConfigLocation) -> Self {
        Self { location }
    }

    /// The saved tools.
    pub fn read(&self) -> Tools {
        parse_tools(&read_json(&self.location.file("tools.json")).unwrap_or(Value::Null))
    }

    /// Saves tools (untrusted), refusing invalid ones.
    pub fn write(&self, value: &Value) -> Result<(), String> {
        let tools = parse_tools(value);
        let problem = validate_tools(&tools);
        if !problem.is_empty() {
            return Err(problem);
        }
        write_typed(&self.location.file("tools.json"), &tools, 0o644)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn store() -> (tempfile::TempDir, ToolsStore) {
        let dir = tempfile::tempdir().unwrap();
        let store = ToolsStore::new(ConfigLocation::new("/h", dir.path().to_path_buf()));
        (dir, store)
    }

    #[test]
    fn nothing_saved_is_vscode_enabled_for_several_repositories() {
        let (_dir, store) = store();
        let tools = store.read();
        assert!(tools.vscode.enabled);
        assert_eq!(tools.vscode.workspace_mode, WorkspaceMode::Multiple);
        assert!(tools.custom.is_empty());
    }

    #[test]
    fn reads_the_mode_and_drops_what_is_wrong() {
        let tools = parse_tools(&json!({
            "vscode": {"enabled": false, "workspaceMode": "always"},
            "custom": [
                {"id": "a", "name": " Zed ", "icon": " ", "command": " zed {path} "},
                {"id": "a", "name": "dup", "command": "x"},
                {"id": "", "name": "none", "command": "x"},
                {"name": "no id", "command": "x"},
                "nonsense"
            ]
        }));
        assert!(!tools.vscode.enabled);
        assert_eq!(tools.vscode.workspace_mode, WorkspaceMode::Always);
        assert_eq!(tools.custom.len(), 1);
        assert_eq!(tools.custom[0].name, "Zed");
        assert_eq!(tools.custom[0].icon, "");
        assert_eq!(tools.custom[0].command, "zed {path}");
        let unknown = parse_tools(&json!({"vscode": {"workspaceMode": "sometimes"}}));
        assert_eq!(unknown.vscode.workspace_mode, WorkspaceMode::Multiple);
        assert!(unknown.vscode.enabled);
    }

    #[test]
    fn refuses_invalid_tools_and_saves_valid_ones() {
        let (_dir, store) = store();
        let blank = json!({"custom": [{"id": "a", "name": " ", "command": "x"}]});
        assert_eq!(
            store.write(&blank).unwrap_err(),
            "Every custom tool needs a name."
        );
        let no_command = json!({"custom": [{"id": "a", "name": "Zed", "command": ""}]});
        assert_eq!(
            store.write(&no_command).unwrap_err(),
            "The tool “Zed” needs a command."
        );
        let twice = json!({"custom": [
            {"id": "a", "name": "Zed", "command": "x"},
            {"id": "b", "name": " zed ", "command": "y"}
        ]});
        assert_eq!(
            store.write(&twice).unwrap_err(),
            "Two tools are named “zed”."
        );
        let http = json!({"custom": [{"id": "a", "name": "Zed", "icon": "http://x.io/a.png", "command": "x"}]});
        assert_eq!(
            store.write(&http).unwrap_err(),
            "The icon of “Zed” must be an https:// address or a file."
        );
        let vscode = json!({"custom": [{"id": "a", "name": "VS Code", "command": "x"}]});
        assert!(store.write(&vscode).is_err());

        store
            .write(&json!({
                "vscode": {"enabled": true, "workspaceMode": "never"},
                "custom": [{"id": "a", "name": "Zed", "icon": "", "command": "zed {path}"}]
            }))
            .unwrap();
        let saved = store.read();
        assert_eq!(saved.vscode.workspace_mode, WorkspaceMode::Never);
        assert_eq!(saved.custom_tool("a").unwrap().command, "zed {path}");
        assert!(saved.custom_tool("b").is_none());
    }
}
