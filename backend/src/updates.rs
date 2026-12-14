//! The app's new releases: asks GitHub for the latest one, in the background at a set frequency
//! too. The newer release the last successful check found is kept (in memory) and reported when
//! it changes.
//!
//! A release only counts once every file this system needs is attached to it (`required_assets`):
//! the release workflow creates the release first, then attaches the packages as they are built,
//! and `latest.json` last. Until then the check answers with the newest complete release.
//!
//! A release build can replace itself (`canInstall`): Tauri's updater plugin downloads the
//! package the release publishes for this system, checks its signature against the public key of
//! `tauri.conf.json`, installs it and restarts the app. Any other build (a local or a development
//! one, unsigned; a Linux build that isn't an AppImage) shows the release's page to download it by
//! hand.

use serde::Serialize;
use std::sync::{Arc, Mutex};
use std::time::Duration;

/// The repository publishing the releases.
pub const REPOSITORY: &str = "cimourdain/grepo";
const API_URL: &str = "https://api.github.com";
/// How many releases the changelog reads: the ones between the app's version and the latest.
const CHANGELOG_RELEASES: u32 = 30;
const TIMEOUT: Duration = Duration::from_secs(15);

/// A release newer than the app.
#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AvailableUpdate {
    /// Always `available`: how the page tells it from the other answers of a check.
    pub status: &'static str,
    pub latest_version: String,
    /// The release's page, to download it by hand.
    pub release_url: String,
    /// Whether the app can replace itself with that release.
    pub can_install: bool,
}

/// The notes of one release, for the changelog from the current version to the latest release.
#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ReleaseNotes {
    /// The release's version (`1.2.3`).
    pub version: String,
    /// The release's page.
    pub release_url: String,
    /// The release's notes (Markdown), empty when it has none.
    pub notes: String,
}

/// The answer of a check for a new release.
#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(tag = "status", rename_all = "kebab-case")]
pub enum UpdateCheck {
    #[serde(rename_all = "camelCase")]
    UpToDate {
        latest_version: String,
    },
    #[serde(rename_all = "camelCase")]
    Available {
        latest_version: String,
        release_url: String,
        can_install: bool,
    },
    Error {
        message: String,
    },
}

/// The version a release's tag names (`grepo-v0.3.0`, `v0.3.0`), `None` when it names none.
pub fn version_of_tag(tag: &str) -> Option<String> {
    let start = tag
        .rfind(|c: char| !(c.is_ascii_digit() || c == '.'))
        .map_or(0, |i| i + 1);
    let version = &tag[start..];
    let parts: Vec<&str> = version.split('.').collect();
    let valid = parts.len() == 3
        && parts
            .iter()
            .all(|p| !p.is_empty() && p.chars().all(|c| c.is_ascii_digit()));
    let preceded_ok = start == 0 || tag[..start].ends_with('v');
    (valid && preceded_ok).then(|| version.to_string())
}

/// The files a release must have attached for a system to use it: its packages and signature, its
/// update manifest, and `latest.json`, which the release workflow attaches last.
///
/// * `version` - the release's version (`1.2.3`).
/// * `os` - the system, as `std::env::consts::OS` names it.
/// * `arch` - the processor, as `std::env::consts::ARCH` names it.
pub fn required_assets(version: &str, os: &str, arch: &str) -> Vec<String> {
    let mut files: Vec<String> = match os {
        "linux" => vec![
            format!("Grepo-{version}.AppImage"),
            format!("Grepo-{version}.AppImage.sig"),
            "latest-linux.yml".into(),
        ],
        "windows" => vec![
            format!("Grepo-Setup-{version}.exe"),
            format!("Grepo-Setup-{version}.exe.sig"),
            format!("Grepo-{version}-portable.exe"),
            "latest.yml".into(),
        ],
        "macos" => {
            let arch = if arch == "aarch64" { "arm64" } else { "x64" };
            vec![
                format!("Grepo-{version}-{arch}.dmg"),
                format!("Grepo-{version}-{arch}.app.tar.gz"),
                format!("Grepo-{version}-{arch}.app.tar.gz.sig"),
            ]
        }
        _ => vec![],
    };
    files.push("latest.json".into());
    files
}

/// Tells whether a `major.minor.patch` version comes after another one.
pub fn is_newer_version(version: &str, than: &str) -> bool {
    let numbers = |text: &str| -> Vec<u64> {
        text.split('.')
            .map(|part| part.parse().unwrap_or(0))
            .collect()
    };
    let (left, right) = (numbers(version), numbers(than));
    (0..3)
        .map(|i| {
            (
                left.get(i).copied().unwrap_or(0),
                right.get(i).copied().unwrap_or(0),
            )
        })
        .find(|(a, b)| a != b)
        .is_some_and(|(a, b)| a > b)
}

/// What a change of the known release tells.
pub type OnAvailableChange = Arc<dyn Fn(Option<AvailableUpdate>) + Send + Sync>;

pub struct AppUpdates {
    current_version: String,
    can_install: bool,
    api_url: String,
    /// The system the app runs on (`std::env::consts::OS`): decides which files a release needs.
    os: String,
    /// The processor the app runs on (`std::env::consts::ARCH`).
    arch: String,
    client: reqwest::Client,
    found: Mutex<Option<AvailableUpdate>>,
    on_change: OnAvailableChange,
    timer: Mutex<Option<tauri::async_runtime::JoinHandle<()>>>,
}

impl AppUpdates {
    pub fn new(
        current_version: &str,
        can_install: bool,
        on_change: OnAvailableChange,
    ) -> Arc<Self> {
        Self::with_api_url(current_version, API_URL, can_install, on_change)
    }

    pub fn with_api_url(
        current_version: &str,
        api_url: &str,
        can_install: bool,
        on_change: OnAvailableChange,
    ) -> Arc<Self> {
        Arc::new(Self {
            current_version: current_version.to_string(),
            can_install,
            api_url: api_url.trim_end_matches('/').to_string(),
            os: std::env::consts::OS.to_string(),
            arch: std::env::consts::ARCH.to_string(),
            client: reqwest::Client::builder()
                .user_agent("grepo")
                .timeout(TIMEOUT)
                .build()
                .unwrap_or_default(),
            found: Mutex::default(),
            on_change,
            timer: Mutex::default(),
        })
    }

    /// Whether this build can replace itself with a newer release.
    pub fn can_install(&self) -> bool {
        self.can_install
    }

    /// The newer release the last successful check found, `None` when none.
    pub fn available(&self) -> Option<AvailableUpdate> {
        self.found.lock().ok().and_then(|found| found.clone())
    }

    /// Starts, restarts or stops the background checks; with a frequency a check runs right away.
    pub fn schedule(self: &Arc<Self>, hours: Option<u64>) {
        if let Some(handle) = self.timer.lock().ok().and_then(|mut t| t.take()) {
            handle.abort();
        }
        let Some(hours) = hours.filter(|h| *h > 0) else {
            return;
        };
        let me = self.clone();
        let handle = tauri::async_runtime::spawn(async move {
            loop {
                me.check().await;
                tokio::time::sleep(Duration::from_secs(hours * 3600)).await;
            }
        });
        if let Ok(mut timer) = self.timer.lock() {
            *timer = Some(handle);
        }
    }

    /// Asks GitHub for the latest release, and remembers it when it is newer.
    pub async fn check(&self) -> UpdateCheck {
        let result = self.ask().await;
        // A failed check says nothing: what was found before is kept.
        match &result {
            UpdateCheck::Error { .. } => {}
            UpdateCheck::Available {
                latest_version,
                release_url,
                can_install,
            } => self.remember(Some(AvailableUpdate {
                status: "available",
                latest_version: latest_version.clone(),
                release_url: release_url.clone(),
                can_install: *can_install,
            })),
            UpdateCheck::UpToDate { .. } => self.remember(None),
        }
        result
    }

    fn remember(&self, found: Option<AvailableUpdate>) {
        let Ok(mut known) = self.found.lock() else {
            return;
        };
        if known.as_ref().map(|k| &k.latest_version) == found.as_ref().map(|f| &f.latest_version) {
            return;
        }
        *known = found.clone();
        drop(known);
        (self.on_change)(found);
    }

    async fn ask(&self) -> UpdateCheck {
        match self.latest().await {
            Ok(check) => check,
            Err(reason) => UpdateCheck::Error {
                message: format!("Could not check for updates: {reason}"),
            },
        }
    }

    /// Lists the newest releases GitHub has, most recent first.
    async fn releases(&self, count: u32) -> Result<serde_json::Value, String> {
        let response = self
            .client
            .get(format!(
                "{}/repos/{REPOSITORY}/releases?per_page={count}",
                self.api_url
            ))
            .header("Accept", "application/vnd.github+json")
            .send()
            .await
            .map_err(|e| e.to_string().chars().take(300).collect::<String>())?;
        if !response.status().is_success() {
            return Err(format!("GitHub answered {}.", response.status().as_u16()));
        }
        response.json().await.map_err(|e| e.to_string())
    }

    /// The notes of the releases after this app's version, up to the newer release a check found,
    /// the most recent first: what changed by updating.
    ///
    /// # Errors
    ///
    /// GitHub could not be reached or answered with an error.
    pub async fn changelog(&self) -> Result<Vec<ReleaseNotes>, String> {
        let Some(latest) = self.available().map(|found| found.latest_version) else {
            return Ok(vec![]);
        };
        let releases = self.releases(CHANGELOG_RELEASES).await?;
        Ok(releases
            .as_array()
            .into_iter()
            .flatten()
            .filter(|release| release["draft"].as_bool() != Some(true))
            .filter_map(|release| {
                let tag = release["tag_name"].as_str()?;
                let version = version_of_tag(tag)?;
                (is_newer_version(&version, &self.current_version)
                    && !is_newer_version(&version, &latest))
                .then(|| ReleaseNotes {
                    release_url: release_url(tag),
                    notes: release["body"].as_str().unwrap_or("").trim().to_string(),
                    version,
                })
            })
            .collect())
    }

    /// The newest published release with every file of this system attached, compared with the app.
    async fn latest(&self) -> Result<UpdateCheck, String> {
        let releases = self.releases(10).await?;
        let found = releases
            .as_array()
            .into_iter()
            .flatten()
            .find_map(|release| {
                if release["draft"].as_bool() == Some(true)
                    || release["prerelease"].as_bool() == Some(true)
                {
                    return None;
                }
                let tag = release["tag_name"].as_str()?;
                let version = version_of_tag(tag)?;
                let names: Vec<&str> = release["assets"]
                    .as_array()
                    .into_iter()
                    .flatten()
                    .filter_map(|asset| asset["name"].as_str())
                    .collect();
                required_assets(&version, &self.os, &self.arch)
                    .iter()
                    .all(|required| names.contains(&required.as_str()))
                    .then(|| (tag.to_string(), version))
            });
        // No complete release yet (the first one is still being built): nothing newer to offer.
        let Some((tag, latest_version)) = found else {
            return Ok(UpdateCheck::UpToDate {
                latest_version: self.current_version.clone(),
            });
        };
        if !is_newer_version(&latest_version, &self.current_version) {
            return Ok(UpdateCheck::UpToDate { latest_version });
        }
        Ok(UpdateCheck::Available {
            latest_version,
            release_url: release_url(&tag),
            can_install: self.can_install,
        })
    }
}

/// The page of the release a tag names.
fn release_url(tag: &str) -> String {
    let encoded: String = url::form_urlencoded::byte_serialize(tag.as_bytes()).collect();
    format!("https://github.com/{REPOSITORY}/releases/tag/{encoded}")
}

/// Tells whether a build can replace itself: only a release build (the others aren't signed), and,
/// on Linux, only when it runs from an AppImage (the one package the updater replaces).
///
/// * `flavor` - what the build was made as (`GREPO_BUILD`: `release`, `local`…), `None` in development.
/// * `linux` - whether the system is Linux.
/// * `appimage` - whether the app runs from an AppImage.
pub fn can_install_update(flavor: Option<&str>, linux: bool, appimage: bool) -> bool {
    flavor == Some("release") && (!linux || appimage)
}

/// Downloads the release published for this system, installs it, and tells the progress as a
/// percentage. The updater checks the package's signature with the public key of the
/// configuration: nothing unsigned is installed.
///
/// # Errors
///
/// The reason the update failed: no release for this system, a download, signature or
/// installation failure.
pub async fn install(
    app: &tauri::AppHandle,
    on_progress: impl Fn(u8) + Send + 'static,
) -> Result<(), String> {
    use tauri_plugin_updater::UpdaterExt;
    let updater = app.updater().map_err(|e| e.to_string())?;
    let update = updater
        .check()
        .await
        .map_err(|e| format!("Could not check the update: {e}"))?
        .ok_or("No newer release is published for this system.")?;
    let mut downloaded: u64 = 0;
    update
        .download_and_install(
            move |chunk, total| {
                downloaded += chunk as u64;
                if let Some(total) = total.filter(|t| *t > 0) {
                    on_progress((downloaded * 100 / total).min(100) as u8);
                }
            },
            || {},
        )
        .await
        .map_err(|e| format!("Could not install the update: {e}"))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::test_support::serve;
    use serde_json::json;
    use tauri::async_runtime::block_on;

    #[test]
    fn reads_the_version_of_a_tag() {
        assert_eq!(version_of_tag("grepo-v0.3.0").as_deref(), Some("0.3.0"));
        assert_eq!(version_of_tag("v1.20.3").as_deref(), Some("1.20.3"));
        assert_eq!(version_of_tag("0.3.0").as_deref(), Some("0.3.0"));
        assert_eq!(version_of_tag("nightly"), None);
        assert_eq!(version_of_tag("grepo-0.3.0"), None);
        assert_eq!(version_of_tag("v1.2"), None);
    }

    #[test]
    fn only_a_release_build_replaces_itself() {
        assert!(can_install_update(Some("release"), false, false));
        assert!(can_install_update(Some("release"), true, true));
        assert!(!can_install_update(Some("release"), true, false));
        assert!(!can_install_update(Some("local"), false, false));
        assert!(!can_install_update(None, false, false));
    }

    #[test]
    fn compares_versions() {
        assert!(is_newer_version("0.3.0", "0.2.9"));
        assert!(is_newer_version("1.0.0", "0.9.9"));
        assert!(is_newer_version("0.10.0", "0.9.0"));
        assert!(!is_newer_version("0.2.9", "0.3.0"));
        assert!(!is_newer_version("0.3.0", "0.3.0"));
    }

    /// A release as GitHub lists it, with the files of this system attached, or only `latest.json`.
    fn release(tag: &str, complete: bool) -> serde_json::Value {
        let version = version_of_tag(tag).unwrap_or_default();
        let files = if complete {
            required_assets(&version, std::env::consts::OS, std::env::consts::ARCH)
        } else {
            vec!["latest.json".to_string()]
        };
        json!({
            "tag_name": tag,
            "assets": files.iter().map(|name| json!({"name": name})).collect::<Vec<_>>()
        })
    }

    #[test]
    fn a_release_needs_the_files_of_each_system() {
        assert_eq!(
            required_assets("1.2.0", "linux", "x86_64"),
            [
                "Grepo-1.2.0.AppImage",
                "Grepo-1.2.0.AppImage.sig",
                "latest-linux.yml",
                "latest.json"
            ]
        );
        assert_eq!(
            required_assets("1.2.0", "windows", "x86_64"),
            [
                "Grepo-Setup-1.2.0.exe",
                "Grepo-Setup-1.2.0.exe.sig",
                "Grepo-1.2.0-portable.exe",
                "latest.yml",
                "latest.json"
            ]
        );
        assert_eq!(
            required_assets("1.2.0", "macos", "aarch64"),
            [
                "Grepo-1.2.0-arm64.dmg",
                "Grepo-1.2.0-arm64.app.tar.gz",
                "Grepo-1.2.0-arm64.app.tar.gz.sig",
                "latest.json"
            ]
        );
        assert!(required_assets("1.2.0", "macos", "x86_64")[0].ends_with("-x64.dmg"));
        assert_eq!(
            required_assets("1.2.0", "freebsd", "x86_64"),
            ["latest.json"]
        );
    }

    #[test]
    fn ignores_the_releases_missing_a_file_of_this_system() {
        let (updates, _) = setup("0.4.0", |_| {
            (
                200,
                vec![],
                json!([
                    release("grepo-v0.6.0", false),
                    {"tag_name": "grepo-v0.5.5", "draft": true, "assets": []},
                    release("grepo-v0.5.0", true),
                    release("grepo-v0.4.0", true)
                ])
                .to_string(),
            )
        });
        assert_eq!(
            block_on(updates.check()),
            UpdateCheck::Available {
                latest_version: "0.5.0".into(),
                release_url: "https://github.com/cimourdain/grepo/releases/tag/grepo-v0.5.0".into(),
                can_install: true
            }
        );
        let (updates, changes) = setup("0.4.0", |_| {
            (
                200,
                vec![],
                json!([release("grepo-v0.5.0", false)]).to_string(),
            )
        });
        assert_eq!(
            block_on(updates.check()),
            UpdateCheck::UpToDate {
                latest_version: "0.4.0".into()
            }
        );
        assert!(changes.lock().unwrap().is_empty());
    }

    #[test]
    fn the_changelog_lists_the_releases_after_this_version_up_to_the_latest() {
        fn notes(tag: &str, body: &str) -> serde_json::Value {
            let mut found = release(tag, true);
            found["body"] = json!(body);
            found
        }
        let (updates, _) = setup("0.4.0", |_| {
            (
                200,
                vec![],
                json!([
                    notes("grepo-v0.7.0", "too new"),
                    notes("grepo-v0.6.0", "  Six.\n"),
                    {"tag_name": "grepo-v0.5.5", "draft": true, "body": "draft"},
                    notes("grepo-v0.5.0", "Five."),
                    notes("grepo-v0.4.0", "current")
                ])
                .to_string(),
            )
        });
        // Nothing is known as newer yet: nothing to tell.
        assert_eq!(block_on(updates.changelog()), Ok(vec![]));
        *updates.found.lock().unwrap() = Some(AvailableUpdate {
            status: "available",
            latest_version: "0.6.0".into(),
            release_url: String::new(),
            can_install: true,
        });
        let versions: Vec<(String, String)> = block_on(updates.changelog())
            .unwrap()
            .into_iter()
            .map(|r| (r.version, r.notes))
            .collect();
        assert_eq!(
            versions,
            [
                ("0.6.0".into(), "Six.".into()),
                ("0.5.0".into(), "Five.".into())
            ]
        );
    }

    #[test]
    fn the_changelog_reports_a_failure() {
        let (updates, _) = setup("0.4.0", |_| (500, vec![], "{}".into()));
        *updates.found.lock().unwrap() = Some(AvailableUpdate {
            status: "available",
            latest_version: "0.5.0".into(),
            release_url: String::new(),
            can_install: true,
        });
        assert_eq!(
            block_on(updates.changelog()),
            Err("GitHub answered 500.".to_string())
        );
    }

    type Changes = Arc<Mutex<Vec<Option<String>>>>;

    fn setup(
        current: &str,
        answer: impl Fn(&crate::test_support::Received) -> crate::test_support::Answer
            + Send
            + Sync
            + 'static,
    ) -> (Arc<AppUpdates>, Changes) {
        let (base, _) = serve(answer);
        let changes: Changes = Arc::default();
        let log = changes.clone();
        let updates = AppUpdates::with_api_url(
            current,
            &base,
            true,
            Arc::new(move |found| log.lock().unwrap().push(found.map(|f| f.latest_version))),
        );
        (updates, changes)
    }

    #[test]
    fn finds_a_newer_release_and_reports_the_change_once() {
        let (updates, changes) = setup("0.4.0", |_| {
            (
                200,
                vec![],
                json!([release("grepo-v0.5.0", true)]).to_string(),
            )
        });
        let check = block_on(updates.check());
        assert_eq!(
            check,
            UpdateCheck::Available {
                latest_version: "0.5.0".into(),
                release_url: "https://github.com/cimourdain/grepo/releases/tag/grepo-v0.5.0".into(),
                can_install: true
            }
        );
        block_on(updates.check());
        assert_eq!(updates.available().unwrap().latest_version, "0.5.0");
        assert_eq!(*changes.lock().unwrap(), vec![Some("0.5.0".to_string())]);
    }

    #[test]
    fn up_to_date_forgets_a_known_release() {
        let (updates, changes) = setup("0.5.0", |_| {
            (200, vec![], json!([release("v0.5.0", true)]).to_string())
        });
        *updates.found.lock().unwrap() = Some(AvailableUpdate {
            status: "available",
            latest_version: "0.4.9".into(),
            release_url: String::new(),
            can_install: false,
        });
        assert_eq!(
            block_on(updates.check()),
            UpdateCheck::UpToDate {
                latest_version: "0.5.0".into()
            }
        );
        assert_eq!(updates.available(), None);
        assert_eq!(*changes.lock().unwrap(), vec![None]);
    }

    #[test]
    fn a_failed_check_keeps_what_was_found() {
        let (updates, changes) = setup("0.4.0", |_| (500, vec![], "{}".into()));
        *updates.found.lock().unwrap() = Some(AvailableUpdate {
            status: "available",
            latest_version: "0.5.0".into(),
            release_url: String::new(),
            can_install: false,
        });
        assert_eq!(
            block_on(updates.check()),
            UpdateCheck::Error {
                message: "Could not check for updates: GitHub answered 500.".into()
            }
        );
        assert!(updates.available().is_some());
        assert!(changes.lock().unwrap().is_empty());
        let (updates, _) = setup("0.4.0", |_| (200, vec![], "not json".into()));
        assert!(matches!(
            block_on(updates.check()),
            UpdateCheck::Error { .. }
        ));
    }

    #[test]
    fn the_answers_have_the_shape_the_page_reads() {
        let up = serde_json::to_value(UpdateCheck::UpToDate {
            latest_version: "1.0.0".into(),
        })
        .unwrap();
        assert_eq!(
            up,
            json!({"status": "up-to-date", "latestVersion": "1.0.0"})
        );
        let available = serde_json::to_value(AvailableUpdate {
            status: "available",
            latest_version: "1.0.0".into(),
            release_url: "u".into(),
            can_install: false,
        })
        .unwrap();
        assert_eq!(
            available,
            json!({"status": "available", "latestVersion": "1.0.0", "releaseUrl": "u", "canInstall": false})
        );
        let error = serde_json::to_value(UpdateCheck::Error {
            message: "m".into(),
        })
        .unwrap();
        assert_eq!(error, json!({"status": "error", "message": "m"}));
    }
}
