//! `git clone` over SSH, with a checked `org`/`name` (the page never sends a URL).

use crate::config::is_absolute_path;
use serde_json::Value;
use std::fs;
use std::future::Future;
use std::path::Path;
use std::pin::Pin;
use std::process::Stdio;
use std::time::Duration;

/// How long a clone is given.
const CLONE_TIMEOUT: Duration = Duration::from_secs(10 * 60);

/// What runs `git` with arguments.
pub type GitRunner = Box<
    dyn Fn(Vec<String>) -> Pin<Box<dyn Future<Output = Result<(), String>> + Send>> + Send + Sync,
>;

/// Runs the `git` command, never asking for a password in a terminal.
pub fn run_git() -> GitRunner {
    Box::new(|args| {
        Box::pin(async move {
            let mut command = tokio_command("git");
            command
                .args(&args)
                .env("GIT_TERMINAL_PROMPT", "0")
                .stdin(Stdio::null())
                .stdout(Stdio::null())
                .stderr(Stdio::piped())
                .kill_on_drop(true);
            let child = command.spawn().map_err(|error| {
                if error.kind() == std::io::ErrorKind::NotFound {
                    "The `git` command was not found.".to_string()
                } else {
                    error.to_string()
                }
            })?;
            let output = tokio::time::timeout(CLONE_TIMEOUT, child.wait_with_output())
                .await
                .map_err(|_| "git took too long.".to_string())?
                .map_err(|e| e.to_string())?;
            if output.status.success() {
                Ok(())
            } else {
                let text = String::from_utf8_lossy(&output.stderr).trim().to_string();
                Err(if text.is_empty() {
                    format!(
                        "git exited with {}.",
                        output
                            .status
                            .code()
                            .map_or("a signal".into(), |c| c.to_string())
                    )
                } else {
                    text
                })
            }
        })
    })
}

fn tokio_command(program: &str) -> tokio::process::Command {
    tokio::process::Command::new(program)
}

fn valid_part(part: &str) -> bool {
    !part.is_empty()
        && part != "."
        && part != ".."
        && part
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, '_' | '.' | '-'))
}

/// Clones `org/name` into a subfolder of `target_folder`; `Ok` is the clone's path.
pub async fn clone_repository(
    org: &Value,
    name: &Value,
    target_folder: &str,
    run: &GitRunner,
) -> Result<String, String> {
    let (Some(org), Some(name)) = (
        org.as_str().filter(|p| valid_part(p)),
        name.as_str().filter(|p| valid_part(p)),
    ) else {
        return Err("This repository name is not valid.".into());
    };
    if !is_absolute_path(target_folder) {
        return Err("The clone path must be absolute.".into());
    }
    let destination = Path::new(target_folder).join(name);
    let destination = destination.to_string_lossy().into_owned();
    if Path::new(&destination).exists() {
        return Err(format!("“{destination}” already exists."));
    }
    fs::create_dir_all(target_folder).map_err(|e| e.to_string())?;
    run(vec![
        "clone".into(),
        "--".into(),
        format!("git@github.com:{org}/{name}.git"),
        destination.clone(),
    ])
    .await?;
    Ok(destination)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;
    use std::sync::{Arc, Mutex};
    use tauri::async_runtime::block_on;

    fn recording(result: Result<(), String>) -> (GitRunner, Arc<Mutex<Vec<Vec<String>>>>) {
        let calls: Arc<Mutex<Vec<Vec<String>>>> = Arc::default();
        let log = calls.clone();
        let runner: GitRunner = Box::new(move |args| {
            log.lock().unwrap().push(args);
            let result = result.clone();
            Box::pin(async move { result })
        });
        (runner, calls)
    }

    #[test]
    fn clones_over_ssh_into_a_subfolder() {
        let dir = tempfile::tempdir().unwrap();
        let target = dir.path().join("code");
        let (runner, calls) = recording(Ok(()));
        let path = block_on(clone_repository(
            &json!("acme"),
            &json!("shop"),
            target.to_str().unwrap(),
            &runner,
        ))
        .unwrap();
        assert_eq!(path, target.join("shop").to_string_lossy());
        assert_eq!(
            calls.lock().unwrap()[0],
            vec!["clone", "--", "git@github.com:acme/shop.git", &path]
        );
        assert!(target.exists());
    }

    #[test]
    fn refuses_names_that_could_be_an_option_or_a_path() {
        let (runner, calls) = recording(Ok(()));
        for (org, name) in [
            ("--upload-pack=x", "r"),
            ("a", ".."),
            ("a", "b/c"),
            ("", "r"),
            ("a", "b c"),
        ] {
            let error =
                block_on(clone_repository(&json!(org), &json!(name), "/tmp", &runner)).unwrap_err();
            assert_eq!(error, "This repository name is not valid.");
        }
        assert!(block_on(clone_repository(&json!(1), &json!("r"), "/tmp", &runner)).is_err());
        assert!(calls.lock().unwrap().is_empty());
    }

    #[test]
    fn needs_an_absolute_path_and_a_free_destination() {
        let (runner, _) = recording(Ok(()));
        assert_eq!(
            block_on(clone_repository(
                &json!("a"),
                &json!("r"),
                "relative",
                &runner
            ))
            .unwrap_err(),
            "The clone path must be absolute."
        );
        let dir = tempfile::tempdir().unwrap();
        fs::create_dir_all(dir.path().join("r")).unwrap();
        let error = block_on(clone_repository(
            &json!("a"),
            &json!("r"),
            dir.path().to_str().unwrap(),
            &runner,
        ))
        .unwrap_err();
        assert!(error.ends_with("already exists."));
    }

    #[test]
    fn reports_what_git_said() {
        let dir = tempfile::tempdir().unwrap();
        let (runner, _) = recording(Err("Permission denied".into()));
        let error = block_on(clone_repository(
            &json!("a"),
            &json!("r"),
            dir.path().to_str().unwrap(),
            &runner,
        ))
        .unwrap_err();
        assert_eq!(error, "Permission denied");
    }
}
