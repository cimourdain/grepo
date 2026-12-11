//! Runs an action of the Repos page on repositories:
//!
//! - Github: opens the repository's GitHub page, built from its git remote;
//! - Circleci: opens its CircleCI pipelines, when a `.circleci/` folder is at its root;
//! - VSCode: opens the repositories in one VS Code window, through a temporary workspace file;
//! - All: the three.
//!
//! What opens a URL or VS Code is injected, so the logic runs in tests without a desktop.

use crate::repositories::{circleci_url_of, github_url_of, Repository};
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
    /// Where the temporary workspace files are written.
    fn workspace_directory(&self) -> PathBuf;
    /// The colors of a workspace window (random by default).
    fn colors(&self) -> WorkspaceColors {
        random_workspace_colors()
    }
}

/// Reads an action sent by the page (untrusted).
pub fn parse_repository_action(value: &Value) -> Option<&'static str> {
    ["github", "circleci", "vscode", "all"]
        .into_iter()
        .find(|action| value == action)
}

fn actions_of(choice: &str) -> Vec<&'static str> {
    if choice == "all" {
        vec!["github", "circleci", "vscode"]
    } else {
        vec![["github", "circleci", "vscode"]
            .into_iter()
            .find(|a| *a == choice)
            .unwrap_or("github")]
    }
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
    let Some(github) = &repository.github else {
        return result("skipped", "The repository has no GitHub remote.");
    };
    if action == "circleci" && !repository.has_circleci {
        return result("skipped", "The repository has no .circleci folder.");
    }
    let url = if action == "github" {
        github_url_of(github)
    } else {
        circleci_url_of(github)
    };
    match environment.open_url(&url) {
        Ok(()) => result("done", ""),
        Err(message) => result("failed", &message),
    }
}

/// Runs an action on repositories; returns what happened, per action and repository.
pub fn run_repository_action(
    choice: &str,
    repositories: &[&Repository],
    environment: &dyn ActionEnvironment,
) -> Vec<RepositoryActionOutcome> {
    let mut outcomes = Vec::new();
    for action in actions_of(choice) {
        if action == "vscode" {
            if repositories.is_empty() {
                continue;
            }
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
            outcomes.push(match opened {
                Ok(()) => outcome(action, &label, "done", ""),
                Err(message) => outcome(action, &label, "failed", &message),
            });
            continue;
        }
        for repository in repositories {
            outcomes.push(open_repository_page(action, repository, environment));
        }
    }
    outcomes
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::repositories::GithubRemote;
    use std::cell::RefCell;

    struct Fake {
        urls: RefCell<Vec<String>>,
        workspaces: RefCell<Vec<PathBuf>>,
        directory: PathBuf,
        fail: bool,
    }

    impl Fake {
        fn new(directory: PathBuf) -> Self {
            Self {
                urls: RefCell::default(),
                workspaces: RefCell::default(),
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
            remote_url: None,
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
        let outcomes = run_repository_action("circleci", &[&a, &b, &c], &fake);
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
        run_repository_action("github", &[&a], &fake);
        assert_eq!(fake.urls.borrow()[1], "https://github.com/acme/a");
    }

    #[test]
    fn opens_one_workspace_for_all_the_repositories() {
        let dir = tempfile::tempdir().unwrap();
        let fake = Fake::new(dir.path().join("workspaces"));
        let (a, b) = (repository("a", true, false), repository("b", true, false));
        let outcomes = run_repository_action("vscode", &[&a, &b], &fake);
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

    #[test]
    fn all_runs_the_three_actions() {
        let dir = tempfile::tempdir().unwrap();
        let fake = Fake::new(dir.path().to_path_buf());
        let a = repository("a", true, true);
        let outcomes = run_repository_action("all", &[&a], &fake);
        let actions: Vec<&str> = outcomes.iter().map(|o| o.action.as_str()).collect();
        assert_eq!(actions, vec!["github", "circleci", "vscode"]);
        assert!(run_repository_action("vscode", &[], &fake).is_empty());
    }

    #[test]
    fn reports_a_failure() {
        let dir = tempfile::tempdir().unwrap();
        let mut fake = Fake::new(dir.path().to_path_buf());
        fake.fail = true;
        let a = repository("a", true, false);
        let outcomes = run_repository_action("all", &[&a], &fake);
        assert_eq!(outcomes[0].status, "failed");
        assert_eq!(outcomes[0].message, "no browser");
        assert_eq!(outcomes[2].status, "failed");
        assert!(outcomes[2].message.contains("`code` command"));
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
        assert_eq!(parse_repository_action(&json!("vscode")), Some("vscode"));
        assert_eq!(parse_repository_action(&json!("rm")), None);
        assert_eq!(parse_repository_action(&json!(1)), None);
    }
}
