//! Runs an action of the Repos page on repositories:
//!
//! - Git: opens the repository's page on its git provider (GitHub, GitLab, Gitea or another host),
//!   built from its git remote;
//! - Circleci: opens its CircleCI pipelines, when a `.circleci/` folder is at its root;
//! - VSCode: opens the repositories in VS Code, as Settings → Tools tells: a window per repository,
//!   or one window for all of them through a temporary workspace file;
//! - a custom tool (`tool:<id>`): runs its command on each repository;
//! - All: Git, Circleci and every enabled tool.
//!
//! What opens a URL or VS Code is injected, so the logic runs in tests without a desktop.

use crate::repositories::{circleci_url_of, git_remote_url_of, parse_git_remote, Repository};
use crate::tools::{Tools, WorkspaceMode};
use serde::Serialize;
use serde_json::{json, Value};
use std::fs;
use std::path::{Path, PathBuf};

/// The colors tinting a workspace's window.
#[derive(Clone, Debug, PartialEq)]
pub struct WorkspaceColors {
    pub background: String,
    pub foreground: String,
}

/// Converts an HSL color (hue 0–360, saturation and lightness 0–1) to `#RRGGBB`.
pub fn hsl_to_hex(hue: f64, saturation: f64, lightness: f64) -> String {
    let chroma = (1.0 - (2.0 * lightness - 1.0).abs()) * saturation;
    let x = chroma * (1.0 - ((hue / 60.0) % 2.0 - 1.0).abs());
    let offset = lightness - chroma / 2.0;
    let (r, g, b) = match hue {
        h if h < 60.0 => (chroma, x, 0.0),
        h if h < 120.0 => (x, chroma, 0.0),
        h if h < 180.0 => (0.0, chroma, x),
        h if h < 240.0 => (0.0, x, chroma),
        h if h < 300.0 => (x, 0.0, chroma),
        _ => (chroma, 0.0, x),
    };
    let channel = |value: f64| format!("{:02X}", ((value + offset) * 255.0).round() as u8);
    format!("#{}{}{}", channel(r), channel(g), channel(b))
}

/// The readable text color on a background: black on a light one, white on a dark one.
pub fn foreground_on(hex: &str) -> &'static str {
    let channel = |start: usize| u32::from_str_radix(&hex[start..start + 2], 16).unwrap_or(0);
    // Perceived brightness (ITU-R BT.601).
    if (channel(1) * 299 + channel(3) * 587 + channel(5) * 114) as f64 / 1000.0 > 140.0 {
        "#000000"
    } else {
        "#FFFFFF"
    }
}

/// Picks random colors: a random hue, pastel enough to stay pleasant, with a readable text color.
pub fn random_workspace_colors() -> WorkspaceColors {
    let background = hsl_to_hex(
        f64::from(fastrand::u32(0..360)),
        0.55 + fastrand::f64() * 0.25,
        0.4 + fastrand::f64() * 0.25,
    );
    WorkspaceColors {
        foreground: foreground_on(&background).into(),
        background,
    }
}

/// Builds the content of a workspace file.
pub fn build_workspace(repositories: &[&Repository], colors: &WorkspaceColors) -> Value {
    json!({
        "folders": repositories.iter().map(|r| json!({"path": r.path, "name": r.folder_name})).collect::<Vec<_>>(),
        "settings": {
            "workbench.colorCustomizations": {
                "titleBar.activeBackground": colors.background,
                "titleBar.inactiveBackground": colors.background,
                "titleBar.activeForeground": colors.foreground,
                "titleBar.inactiveForeground": colors.foreground
            },
            "files.exclude": { "**/.git": false }
        }
    })
}

/// Writes a temporary workspace file; returns its path.
pub fn write_workspace_file(
    directory: &Path,
    repositories: &[&Repository],
    colors: &WorkspaceColors,
    now_ms: u128,
) -> Result<PathBuf, String> {
    fs::create_dir_all(directory).map_err(|e| e.to_string())?;
    let label = if repositories.len() == 1 {
        repositories[0].folder_name.as_str()
    } else {
        "repos"
    };
    let safe: String = label
        .chars()
        .map(|c| {
            if c.is_ascii_alphanumeric() || matches!(c, '_' | '.' | '-') {
                c
            } else {
                '_'
            }
        })
        .collect();
    let path = directory.join(format!("grepo-{safe}-{now_ms}.code-workspace"));
    let text = serde_json::to_string_pretty(&build_workspace(repositories, colors))
        .map_err(|e| e.to_string())?;
    fs::write(&path, format!("{text}\n")).map_err(|e| e.to_string())?;
    Ok(path)
}

/// What happened to one repository for one action.
#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct RepositoryActionOutcome {
    pub action: String,
    pub repository: String,
    pub status: String,
    pub message: String,
}

/// What the action needs from the system.
pub trait ActionEnvironment {
    /// Opens an address in the user's browser.
    fn open_url(&self, url: &str) -> Result<(), String>;
    /// Opens a workspace file in VS Code.
    fn open_workspace(&self, file: &Path) -> Result<(), String>;
    /// Opens a repository's folder in VS Code (a window of its own).
    fn open_folder(&self, folder: &Path) -> Result<(), String>;
    /// Runs the command of a custom tool, in a folder, through the system's shell.
    fn run_command(&self, command: &str, directory: &Path) -> Result<(), String>;
    /// Where the temporary workspace files are written.
    fn workspace_directory(&self) -> PathBuf;
    /// The colors of a workspace window (random by default).
    fn colors(&self) -> WorkspaceColors {
        random_workspace_colors()
    }
}

/// Reads an action sent by the page (untrusted): `github`, `circleci`, `vscode`, `all`, or
/// `tool:<id>` for a custom tool (whether it exists is checked when the action runs).
pub fn parse_repository_action(value: &Value) -> Option<String> {
    let text = value.as_str()?;
    let known = ["git", "circleci", "vscode", "all"].contains(&text);
    let custom = text.strip_prefix("tool:").is_some_and(|id| !id.is_empty());
    (known || custom).then(|| text.to_string())
}

/// The actions a choice stands for: `all` is the two pages and every enabled tool.
fn actions_of(choice: &str, tools: &Tools) -> Vec<String> {
    if choice != "all" {
        return vec![choice.to_string()];
    }
    let mut actions = vec!["git".to_string(), "circleci".to_string()];
    if tools.vscode.enabled {
        actions.push("vscode".into());
    }
    actions.extend(tools.custom.iter().map(|tool| format!("tool:{}", tool.id)));
    actions
}

fn outcome(action: &str, repository: &str, status: &str, message: &str) -> RepositoryActionOutcome {
    RepositoryActionOutcome {
        action: action.into(),
        repository: repository.into(),
        status: status.into(),
        message: message.into(),
    }
}

fn open_repository_page(
    action: &str,
    repository: &Repository,
    environment: &dyn ActionEnvironment,
) -> RepositoryActionOutcome {
    let result =
        |status: &str, message: &str| outcome(action, &repository.folder_name, status, message);
    let url = if action == "git" {
        // The page of any git provider, built from the remote.
        let remote = repository.remote_url.as_deref().and_then(parse_git_remote);
        let Some(remote) = remote else {
            return result("skipped", "The repository has no git remote.");
        };
        git_remote_url_of(&remote)
    } else {
        // CircleCI's pipelines are the ones of a GitHub repository.
        let Some(github) = &repository.github else {
            return result("skipped", "The repository has no GitHub remote.");
        };
        if !repository.has_circleci {
            return result("skipped", "The repository has no .circleci folder.");
        }
        circleci_url_of(github)
    };
    match environment.open_url(&url) {
        Ok(()) => result("done", ""),
        Err(message) => result("failed", &message),
    }
}

/// Quotes a value so that the shell reads it as one word.
pub fn shell_quote(value: &str, windows: bool) -> String {
    if windows {
        // `cmd` has no escape inside double quotes: a double quote can't be part of a value.
        format!("\"{}\"", value.replace('"', ""))
    } else {
        format!("'{}'", value.replace('\'', "'\\''"))
    }
}

/// Fills the placeholders of a custom tool's command for a repository: `{path}` (its local
/// path), `{name}` (its name, the GitHub one when it has a remote) and `{org}` (its GitHub
/// organization, empty without a remote). Each value is quoted: don't quote the placeholders.
pub fn expand_command(template: &str, repository: &Repository, windows: bool) -> String {
    let (org, name) = match &repository.github {
        Some(github) => (github.org.as_str(), github.name.as_str()),
        None => ("", repository.folder_name.as_str()),
    };
    template
        .replace("{path}", &shell_quote(&repository.path, windows))
        .replace("{name}", &shell_quote(name, windows))
        .replace("{org}", &shell_quote(org, windows))
}

fn open_in_workspace(
    action: &str,
    repositories: &[&Repository],
    environment: &dyn ActionEnvironment,
) -> RepositoryActionOutcome {
    let label = if repositories.len() == 1 {
        repositories[0].folder_name.clone()
    } else {
        format!("{} repositories", repositories.len())
    };
    let now = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map_or(0, |d| d.as_millis());
    let opened = write_workspace_file(
        &environment.workspace_directory(),
        repositories,
        &environment.colors(),
        now,
    )
    .and_then(|file| environment.open_workspace(&file));
    match opened {
        Ok(()) => outcome(action, &label, "done", ""),
        Err(message) => outcome(action, &label, "failed", &message),
    }
}

fn run_vscode(
    repositories: &[&Repository],
    tools: &Tools,
    environment: &dyn ActionEnvironment,
) -> Vec<RepositoryActionOutcome> {
    if !tools.vscode.enabled {
        return vec![outcome(
            "vscode",
            "VS Code",
            "skipped",
            "VS Code is disabled in Settings → Tools.",
        )];
    }
    let workspace = match tools.vscode.workspace_mode {
        WorkspaceMode::Never => false,
        WorkspaceMode::Multiple => repositories.len() > 1,
        WorkspaceMode::Always => true,
    };
    if workspace {
        return vec![open_in_workspace("vscode", repositories, environment)];
    }
    repositories
        .iter()
        .map(
            |repository| match environment.open_folder(Path::new(&repository.path)) {
                Ok(()) => outcome("vscode", &repository.folder_name, "done", ""),
                Err(message) => outcome("vscode", &repository.folder_name, "failed", &message),
            },
        )
        .collect()
}

fn run_custom_tool(
    action: &str,
    id: &str,
    repositories: &[&Repository],
    tools: &Tools,
    environment: &dyn ActionEnvironment,
) -> Vec<RepositoryActionOutcome> {
    let Some(tool) = tools.custom_tool(id) else {
        return vec![outcome(
            action,
            "",
            "failed",
            "This tool doesn't exist anymore: see Settings → Tools.",
        )];
    };
    repositories
        .iter()
        .map(|repository| {
            let command = expand_command(&tool.command, repository, cfg!(windows));
            match environment.run_command(&command, Path::new(&repository.path)) {
                Ok(()) => outcome(action, &repository.folder_name, "done", ""),
                Err(message) => outcome(action, &repository.folder_name, "failed", &message),
            }
        })
        .collect()
}

/// Runs an action on repositories; returns what happened, per action and repository.
pub fn run_repository_action(
    choice: &str,
    repositories: &[&Repository],
    tools: &Tools,
    environment: &dyn ActionEnvironment,
) -> Vec<RepositoryActionOutcome> {
    let mut outcomes = Vec::new();
    if repositories.is_empty() {
        return outcomes;
    }
    for action in actions_of(choice, tools) {
        if action == "vscode" {
            outcomes.extend(run_vscode(repositories, tools, environment));
        } else if let Some(id) = action.strip_prefix("tool:") {
            outcomes.extend(run_custom_tool(
                &action,
                id,
                repositories,
                tools,
                environment,
            ));
        } else {
            for repository in repositories {
                outcomes.push(open_repository_page(&action, repository, environment));
            }
        }
    }
    outcomes
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::repositories::GithubRemote;
    use crate::tools::CustomTool;
    use std::cell::RefCell;

    struct Fake {
        urls: RefCell<Vec<String>>,
        workspaces: RefCell<Vec<PathBuf>>,
        folders: RefCell<Vec<PathBuf>>,
        commands: RefCell<Vec<(String, PathBuf)>>,
        directory: PathBuf,
        fail: bool,
    }

    impl Fake {
        fn new(directory: PathBuf) -> Self {
            Self {
                urls: RefCell::default(),
                workspaces: RefCell::default(),
                folders: RefCell::default(),
                commands: RefCell::default(),
                directory,
                fail: false,
            }
        }
    }

    impl ActionEnvironment for Fake {
        fn open_url(&self, url: &str) -> Result<(), String> {
            if self.fail {
                return Err("no browser".into());
            }
            self.urls.borrow_mut().push(url.into());
            Ok(())
        }
        fn open_workspace(&self, file: &Path) -> Result<(), String> {
            if self.fail {
                return Err(
                    "The `code` command was not found: install VS Code or add it to the PATH."
                        .into(),
                );
            }
            self.workspaces.borrow_mut().push(file.into());
            Ok(())
        }
        fn open_folder(&self, folder: &Path) -> Result<(), String> {
            if self.fail {
                return Err("no code".into());
            }
            self.folders.borrow_mut().push(folder.into());
            Ok(())
        }
        fn run_command(&self, command: &str, directory: &Path) -> Result<(), String> {
            if self.fail {
                return Err("no shell".into());
            }
            self.commands
                .borrow_mut()
                .push((command.into(), directory.into()));
            Ok(())
        }
        fn workspace_directory(&self) -> PathBuf {
            self.directory.clone()
        }
        fn colors(&self) -> WorkspaceColors {
            WorkspaceColors {
                background: "#112233".into(),
                foreground: "#FFFFFF".into(),
            }
        }
    }

    fn repository(name: &str, github: bool, circleci: bool) -> Repository {
        Repository {
            folder_name: name.into(),
            clean_name: name.into(),
            clean_parts: vec![],
            branch: None,
            branch_parts: vec![],
            pull_requests: vec![],
            tags: vec![],
            real_name: name.into(),
            path: format!("/code/{name}"),
            remote_url: github.then(|| format!("git@github.com:acme/{name}.git")),
            github: github.then(|| GithubRemote {
                host: "github.com".into(),
                org: "acme".into(),
                name: name.into(),
            }),
            has_circleci: circleci,
        }
    }

    #[test]
    fn converts_colors() {
        assert_eq!(hsl_to_hex(0.0, 1.0, 0.5), "#FF0000");
        assert_eq!(hsl_to_hex(120.0, 1.0, 0.5), "#00FF00");
        assert_eq!(hsl_to_hex(240.0, 1.0, 0.5), "#0000FF");
        assert_eq!(foreground_on("#FFFFFF"), "#000000");
        assert_eq!(foreground_on("#112233"), "#FFFFFF");
        let colors = random_workspace_colors();
        assert_eq!(colors.foreground, foreground_on(&colors.background));
    }

    #[test]
    fn opens_the_github_and_circleci_pages() {
        let dir = tempfile::tempdir().unwrap();
        let fake = Fake::new(dir.path().to_path_buf());
        let (a, b, c) = (
            repository("a", true, true),
            repository("b", true, false),
            repository("c", false, false),
        );
        let outcomes = run_repository_action("circleci", &[&a, &b, &c], &Tools::default(), &fake);
        let statuses: Vec<&str> = outcomes.iter().map(|o| o.status.as_str()).collect();
        assert_eq!(statuses, vec!["done", "skipped", "skipped"]);
        assert_eq!(
            outcomes[1].message,
            "The repository has no .circleci folder."
        );
        assert_eq!(outcomes[2].message, "The repository has no GitHub remote.");
        assert_eq!(
            *fake.urls.borrow(),
            vec!["https://app.circleci.com/pipelines/github/acme/a"]
        );
        run_repository_action("git", &[&a], &Tools::default(), &fake);
        assert_eq!(fake.urls.borrow()[1], "https://github.com/acme/a");
    }

    #[test]
    fn opens_the_page_of_any_git_provider() {
        let dir = tempfile::tempdir().unwrap();
        let fake = Fake::new(dir.path().to_path_buf());
        let mut gitlab = repository("g", false, false);
        gitlab.remote_url = Some("git@gitlab.com:group/sub/g.git".into());
        let mut gitea = repository("t", false, false);
        gitea.remote_url = Some("https://user@git.example.org:8443/me/t.git".into());
        let none = repository("n", false, false);
        let outcomes =
            run_repository_action("git", &[&gitlab, &gitea, &none], &Tools::default(), &fake);
        assert_eq!(
            *fake.urls.borrow(),
            vec![
                "https://gitlab.com/group/sub/g",
                "https://git.example.org/me/t"
            ]
        );
        assert_eq!(outcomes[2].status, "skipped");
        assert_eq!(outcomes[2].message, "The repository has no git remote.");
    }

    #[test]
    fn opens_one_workspace_for_all_the_repositories() {
        let dir = tempfile::tempdir().unwrap();
        let fake = Fake::new(dir.path().join("workspaces"));
        let (a, b) = (repository("a", true, false), repository("b", true, false));
        let outcomes = run_repository_action("vscode", &[&a, &b], &Tools::default(), &fake);
        assert_eq!(outcomes.len(), 1);
        assert_eq!(
            (outcomes[0].action.as_str(), outcomes[0].repository.as_str()),
            ("vscode", "2 repositories")
        );
        let file = fake.workspaces.borrow()[0].clone();
        assert!(file
            .file_name()
            .unwrap()
            .to_string_lossy()
            .starts_with("grepo-repos-"));
        let workspace: Value = serde_json::from_str(&fs::read_to_string(file).unwrap()).unwrap();
        assert_eq!(
            workspace["folders"][1],
            json!({"path": "/code/b", "name": "b"})
        );
        assert_eq!(
            workspace["settings"]["workbench.colorCustomizations"]["titleBar.activeBackground"],
            "#112233"
        );
        assert_eq!(
            workspace["settings"]["files.exclude"],
            json!({"**/.git": false})
        );
    }

    fn with_mode(mode: WorkspaceMode) -> Tools {
        let mut tools = Tools::default();
        tools.vscode.workspace_mode = mode;
        tools
    }

    fn zed() -> CustomTool {
        CustomTool {
            id: "z".into(),
            name: "Zed".into(),
            icon: String::new(),
            command: "zed {path} --org {org} --name {name}".into(),
        }
    }

    #[test]
    fn all_runs_github_circleci_and_every_enabled_tool() {
        let dir = tempfile::tempdir().unwrap();
        let fake = Fake::new(dir.path().to_path_buf());
        let a = repository("a", true, true);
        let mut tools = Tools::default();
        tools.custom.push(zed());
        let outcomes = run_repository_action("all", &[&a], &tools, &fake);
        let actions: Vec<&str> = outcomes.iter().map(|o| o.action.as_str()).collect();
        assert_eq!(actions, vec!["git", "circleci", "vscode", "tool:z"]);

        tools.vscode.enabled = false;
        let outcomes = run_repository_action("all", &[&a], &tools, &fake);
        let actions: Vec<&str> = outcomes.iter().map(|o| o.action.as_str()).collect();
        assert_eq!(actions, vec!["git", "circleci", "tool:z"]);
        assert!(run_repository_action("vscode", &[], &tools, &fake).is_empty());
    }

    #[test]
    fn vscode_never_opens_a_window_per_repository() {
        let dir = tempfile::tempdir().unwrap();
        let fake = Fake::new(dir.path().to_path_buf());
        let (a, b) = (repository("a", true, false), repository("b", true, false));
        let outcomes =
            run_repository_action("vscode", &[&a, &b], &with_mode(WorkspaceMode::Never), &fake);
        assert_eq!(outcomes.len(), 2);
        assert_eq!(
            *fake.folders.borrow(),
            vec![PathBuf::from("/code/a"), PathBuf::from("/code/b")]
        );
        assert!(fake.workspaces.borrow().is_empty());
    }

    #[test]
    fn vscode_only_multiple_opens_a_workspace_for_several_repositories_only() {
        let dir = tempfile::tempdir().unwrap();
        let fake = Fake::new(dir.path().to_path_buf());
        let (a, b) = (repository("a", true, false), repository("b", true, false));
        let tools = with_mode(WorkspaceMode::Multiple);
        run_repository_action("vscode", &[&a], &tools, &fake);
        assert_eq!(*fake.folders.borrow(), vec![PathBuf::from("/code/a")]);
        assert!(fake.workspaces.borrow().is_empty());
        run_repository_action("vscode", &[&a, &b], &tools, &fake);
        assert_eq!(fake.workspaces.borrow().len(), 1);
        assert_eq!(fake.folders.borrow().len(), 1);
    }

    #[test]
    fn vscode_always_opens_a_workspace_even_for_one_repository() {
        let dir = tempfile::tempdir().unwrap();
        let fake = Fake::new(dir.path().to_path_buf());
        let a = repository("a", true, false);
        run_repository_action("vscode", &[&a], &with_mode(WorkspaceMode::Always), &fake);
        assert_eq!(fake.workspaces.borrow().len(), 1);
        assert!(fake.folders.borrow().is_empty());
    }

    #[test]
    fn a_disabled_vscode_is_skipped() {
        let dir = tempfile::tempdir().unwrap();
        let fake = Fake::new(dir.path().to_path_buf());
        let a = repository("a", true, false);
        let mut tools = Tools::default();
        tools.vscode.enabled = false;
        let outcomes = run_repository_action("vscode", &[&a], &tools, &fake);
        assert_eq!(outcomes[0].status, "skipped");
        assert!(fake.folders.borrow().is_empty() && fake.workspaces.borrow().is_empty());
    }

    #[test]
    fn a_custom_tool_runs_its_command_on_each_repository() {
        let dir = tempfile::tempdir().unwrap();
        let fake = Fake::new(dir.path().to_path_buf());
        let (a, c) = (repository("a", true, false), repository("c", false, false));
        let mut tools = Tools::default();
        tools.custom.push(zed());
        let outcomes = run_repository_action("tool:z", &[&a, &c], &tools, &fake);
        assert_eq!(outcomes.len(), 2);
        let commands = fake.commands.borrow();
        if cfg!(windows) {
            assert_eq!(commands[0].0, "zed \"/code/a\" --org \"acme\" --name \"a\"");
        } else {
            assert_eq!(commands[0].0, "zed '/code/a' --org 'acme' --name 'a'");
            assert_eq!(commands[1].0, "zed '/code/c' --org '' --name 'c'");
        }
        assert_eq!(commands[0].1, PathBuf::from("/code/a"));
        let missing = run_repository_action("tool:nope", &[&a], &tools, &fake);
        assert_eq!(missing[0].status, "failed");
    }

    #[test]
    fn placeholders_are_quoted() {
        let a = repository("it's", false, false);
        assert_eq!(expand_command("x {name}", &a, false), "x 'it'\\''s'");
        assert_eq!(expand_command("x {name}", &a, true), "x \"it's\"");
        assert_eq!(shell_quote("a\"b", true), "\"ab\"");
    }

    #[test]
    fn reports_a_failure() {
        let dir = tempfile::tempdir().unwrap();
        let mut fake = Fake::new(dir.path().to_path_buf());
        fake.fail = true;
        let a = repository("a", true, false);
        let mut tools = Tools::default();
        tools.custom.push(zed());
        let outcomes = run_repository_action("all", &[&a], &tools, &fake);
        assert_eq!(outcomes[0].status, "failed");
        assert_eq!(outcomes[0].message, "no browser");
        assert_eq!(outcomes[2].status, "failed");
        assert_eq!(outcomes[2].message, "no code");
        assert_eq!(outcomes[3].message, "no shell");
    }

    #[test]
    fn a_file_name_is_made_safe() {
        let dir = tempfile::tempdir().unwrap();
        let a = repository("we ird/name", true, false);
        let colors = WorkspaceColors {
            background: "#000000".into(),
            foreground: "#FFFFFF".into(),
        };
        let path = write_workspace_file(dir.path(), &[&a], &colors, 42).unwrap();
        assert_eq!(
            path.file_name().unwrap(),
            "grepo-we_ird_name-42.code-workspace"
        );
    }

    #[test]
    fn reads_an_action_of_the_page() {
        assert_eq!(
            parse_repository_action(&json!("vscode")),
            Some("vscode".into())
        );
        assert_eq!(
            parse_repository_action(&json!("tool:abc")),
            Some("tool:abc".into())
        );
        assert_eq!(parse_repository_action(&json!("tool:")), None);
        assert_eq!(parse_repository_action(&json!("rm")), None);
        assert_eq!(parse_repository_action(&json!(1)), None);
    }
}
