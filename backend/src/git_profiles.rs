//! The git profiles of Settings → Git: an account on a git service (GitHub, GitLab or Gitea,
//! possibly self-hosted), each with its own token, organizations, repositories and pull requests.
//!
//! `git-profiles.json` lists them. The first profile, made from the GitHub login the app had
//! before profiles existed, keeps the former files (`github-*.json`) and keyring entry; every
//! other profile keeps its files beside them under names starting with `git-<id>-`. What a
//! profile owns is built by a factory (`ServicesFactory`), once, when it is first needed.

use crate::config::ConfigLocation;
use crate::git_auth::GitAuthStore;
use crate::github_api::GithubApi;
use crate::github_data::{
    GithubOrgsStore, GithubRepositoriesStore, PullRequestSettingsStore, PullRequestsStore,
};
use crate::json_file::{read_json, write_typed};
use crate::refresher::PullRequestsRefresher;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::HashMap;
use std::sync::{Arc, Mutex};

/// The id of the profile that took over the GitHub login of the former versions.
pub const LEGACY_PROFILE_ID: &str = "github";
/// The longest name of a profile.
pub const PROFILE_NAME_MAX_LENGTH: usize = 40;

/// The git services a profile can be an account on.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum GitService {
    Github,
    Gitlab,
    Gitea,
}

impl GitService {
    /// Reads a service sent by the page (untrusted).
    pub fn parse(value: &Value) -> Option<Self> {
        match value.as_str()? {
            "github" => Some(Self::Github),
            "gitlab" => Some(Self::Gitlab),
            "gitea" => Some(Self::Gitea),
            _ => None,
        }
    }

    /// Its name, as the messages say it.
    pub fn label(self) -> &'static str {
        match self {
            Self::Github => "GitHub",
            Self::Gitlab => "GitLab",
            Self::Gitea => "Gitea",
        }
    }

    /// The host used when the profile gives none.
    pub fn default_host(self) -> &'static str {
        match self {
            Self::Github => "github.com",
            Self::Gitlab => "gitlab.com",
            Self::Gitea => "gitea.com",
        }
    }

    /// The address of its API on a host.
    pub fn api_url(self, host: &str) -> String {
        match self {
            // GitHub's API has its own host (GitHub Enterprise isn't supported yet).
            Self::Github => "https://api.github.com".into(),
            Self::Gitlab => format!("https://{host}/api/v4"),
            Self::Gitea => format!("https://{host}/api/v1"),
        }
    }
}

/// An account on a git service.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct GitProfile {
    pub id: String,
    pub service: GitService,
    pub name: String,
    pub host: String,
}

impl GitProfile {
    /// The prefix of the names of the files of this profile.
    pub fn file_prefix(&self) -> String {
        if self.id == LEGACY_PROFILE_ID {
            String::new()
        } else {
            format!("git-{}-", self.id)
        }
    }

    /// The name of the profile's entry in the keyring.
    pub fn keyring_account(&self) -> String {
        if self.id == LEGACY_PROFILE_ID {
            "github-token".into()
        } else {
            format!("git-{}-token", self.id)
        }
    }

    /// The address of the API of the profile's service.
    pub fn api_url(&self) -> String {
        self.service.api_url(&self.host)
    }
}

/// Reads the host a profile was given: a host name (a scheme, a path and the port are dropped).
/// Empty gives the service's own host.
pub fn parse_host(service: GitService, value: &Value) -> Result<String, String> {
    let typed = value.as_str().unwrap_or("").trim();
    if typed.is_empty() {
        return Ok(service.default_host().into());
    }
    let without_scheme = typed
        .strip_prefix("https://")
        .or_else(|| typed.strip_prefix("http://"))
        .unwrap_or(typed);
    let host = without_scheme
        .split('/')
        .next()
        .unwrap_or("")
        .to_lowercase();
    let valid = !host.is_empty()
        && host.len() <= 253
        && host
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '-' | ':'));
    if !valid {
        return Err("The host is not valid: give a host name such as git.example.org.".into());
    }
    if service == GitService::Github && host != service.default_host() {
        return Err("Only github.com is supported for GitHub.".into());
    }
    Ok(host)
}

/// Reads `git-profiles.json`, and writes it.
#[derive(Clone)]
pub struct GitProfilesStore {
    location: ConfigLocation,
}

impl GitProfilesStore {
    pub fn new(location: ConfigLocation) -> Self {
        Self { location }
    }

    /// The profiles. Before the file exists, the GitHub login of the former versions becomes the
    /// first profile.
    pub fn read(&self) -> Vec<GitProfile> {
        let path = self.location.file("git-profiles.json");
        if let Some(raw) = read_json(&path) {
            return raw["profiles"]
                .as_array()
                .map(|list| {
                    list.iter()
                        .filter_map(|p| serde_json::from_value(p.clone()).ok())
                        .collect()
                })
                .unwrap_or_default();
        }
        let former = read_json(&self.location.file("github-auth.json"));
        let logged_in = former.is_some_and(|v| v["login"].as_str().is_some_and(|l| !l.is_empty()));
        let profiles = if logged_in {
            vec![GitProfile {
                id: LEGACY_PROFILE_ID.into(),
                service: GitService::Github,
                name: "GitHub".into(),
                host: GitService::Github.default_host().into(),
            }]
        } else {
            vec![]
        };
        // Kept, so that the profile exists whatever happens to the former file.
        let _ = self.write(&profiles);
        profiles
    }

    fn write(&self, profiles: &[GitProfile]) -> Result<(), String> {
        write_typed(
            &self.location.file("git-profiles.json"),
            &serde_json::json!({ "profiles": profiles }),
            0o644,
        )
    }

    /// Adds a profile (untrusted values), refusing a missing or already used name.
    pub fn add(&self, service: &Value, name: &Value, host: &Value) -> Result<GitProfile, String> {
        let service = GitService::parse(service).ok_or("Choose GitHub, GitLab or Gitea.")?;
        let name: String = name
            .as_str()
            .unwrap_or("")
            .trim()
            .chars()
            .take(PROFILE_NAME_MAX_LENGTH)
            .collect();
        if name.is_empty() {
            return Err("Give the profile a name.".into());
        }
        let host = parse_host(service, host)?;
        let mut profiles = self.read();
        if profiles
            .iter()
            .any(|profile| profile.name.to_lowercase() == name.to_lowercase())
        {
            return Err(format!("A profile is already named “{name}”."));
        }
        let profile = GitProfile {
            id: format!("{:012x}", fastrand::u64(..) & 0xffff_ffff_ffff),
            service,
            name,
            host,
        };
        profiles.push(profile.clone());
        self.write(&profiles)?;
        Ok(profile)
    }

    /// Removes a profile from the list.
    pub fn remove(&self, id: &str) -> Result<(), String> {
        let mut profiles = self.read();
        profiles.retain(|profile| profile.id != id);
        self.write(&profiles)
    }
}

/// What a profile owns.
pub struct ProfileServices {
    pub profile: GitProfile,
    pub auth: GitAuthStore,
    pub orgs: GithubOrgsStore,
    pub repositories: GithubRepositoriesStore,
    pub pull_requests: PullRequestsStore,
    pub pull_request_settings: PullRequestSettingsStore,
    pub refresher: Arc<PullRequestsRefresher>,
}

impl ProfileServices {
    /// A client of the GitHub API with the profile's token.
    pub fn github_api(&self) -> GithubApi {
        let auth = self.auth.clone();
        GithubApi::new(Arc::new(move || auth.token()))
    }

    /// Forgets the token and everything fetched with it.
    pub fn log_out(&self) {
        let _ = self.auth.logout();
        let _ = self.orgs.clear();
        let _ = self.repositories.clear();
        let _ = self.pull_requests.clear();
    }
}

/// Builds what a profile owns.
pub type ServicesFactory = Arc<dyn Fn(&GitProfile) -> Arc<ProfileServices> + Send + Sync>;

/// The profiles, and what each owns.
pub struct GitProfiles {
    store: GitProfilesStore,
    location: ConfigLocation,
    factory: ServicesFactory,
    services: Mutex<HashMap<String, Arc<ProfileServices>>>,
}

impl GitProfiles {
    pub fn new(location: ConfigLocation, factory: ServicesFactory) -> Self {
        Self {
            store: GitProfilesStore::new(location.clone()),
            location,
            factory,
            services: Mutex::default(),
        }
    }

    /// The profiles, in the order they were added.
    pub fn list(&self) -> Vec<GitProfile> {
        self.store.read()
    }

    /// What a profile owns; `None` when there is no such profile (the id is untrusted).
    pub fn get(&self, id: &Value) -> Option<Arc<ProfileServices>> {
        let id = id.as_str()?;
        let profile = self.list().into_iter().find(|profile| profile.id == id)?;
        let mut services = self.services.lock().ok()?;
        Some(
            services
                .entry(profile.id.clone())
                .or_insert_with(|| (self.factory)(&profile))
                .clone(),
        )
    }

    /// What every profile owns.
    pub fn all(&self) -> Vec<Arc<ProfileServices>> {
        self.list()
            .iter()
            .filter_map(|profile| self.get(&Value::String(profile.id.clone())))
            .collect()
    }

    /// Adds a profile (untrusted values).
    pub fn add(&self, service: &Value, name: &Value, host: &Value) -> Result<GitProfile, String> {
        self.store.add(service, name, host)
    }

    /// Deletes a profile: its token, what was fetched with it and its files.
    pub fn delete(&self, id: &Value) -> Result<(), String> {
        let services = self.get(id).ok_or("This profile doesn't exist.")?;
        services.refresher.stop();
        services.log_out();
        let profile = services.profile.clone();
        if let Ok(mut known) = self.services.lock() {
            known.remove(&profile.id);
        }
        self.store.remove(&profile.id)?;
        let prefix = profile.file_prefix();
        if !prefix.is_empty() {
            if let Ok(entries) = std::fs::read_dir(self.location.current()) {
                for entry in entries.flatten() {
                    if entry.file_name().to_string_lossy().starts_with(&prefix) {
                        let _ = std::fs::remove_file(entry.path());
                    }
                }
            }
        }
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn store() -> (tempfile::TempDir, GitProfilesStore) {
        let dir = tempfile::tempdir().unwrap();
        let store = GitProfilesStore::new(ConfigLocation::new("/h", dir.path().to_path_buf()));
        (dir, store)
    }

    #[test]
    fn starts_without_profile() {
        let (_dir, store) = store();
        assert!(store.read().is_empty());
    }

    #[test]
    fn the_former_github_login_becomes_the_first_profile() {
        let (dir, store) = store();
        std::fs::write(
            dir.path().join("github-auth.json"),
            json!({"login": "me", "token": "keyring:", "encrypted": true}).to_string(),
        )
        .unwrap();
        let profiles = store.read();
        assert_eq!(profiles.len(), 1);
        assert_eq!(profiles[0].id, LEGACY_PROFILE_ID);
        assert_eq!(profiles[0].file_prefix(), "");
        assert_eq!(profiles[0].keyring_account(), "github-token");
        // Kept in the list from then on.
        std::fs::remove_file(dir.path().join("github-auth.json")).unwrap();
        assert_eq!(store.read().len(), 1);
    }

    #[test]
    fn adds_and_removes_profiles() {
        let (_dir, store) = store();
        let work = store
            .add(
                &json!("gitlab"),
                &json!(" Work "),
                &json!("https://git.example.org/x"),
            )
            .unwrap();
        assert_eq!(
            (work.name.as_str(), work.host.as_str()),
            ("Work", "git.example.org")
        );
        assert_eq!(work.file_prefix(), format!("git-{}-", work.id));
        assert_eq!(work.api_url(), "https://git.example.org/api/v4");
        let own = store
            .add(&json!("gitea"), &json!("Own"), &json!(""))
            .unwrap();
        assert_eq!(own.host, "gitea.com");
        assert_eq!(own.api_url(), "https://gitea.com/api/v1");
        assert_ne!(work.id, own.id);
        assert_eq!(store.read().len(), 2);
        store.remove(&work.id).unwrap();
        assert_eq!(store.read(), vec![own]);
    }

    #[test]
    fn refuses_what_is_wrong() {
        let (_dir, store) = store();
        let add = |service: Value, name: &str, host: &str| {
            store.add(&service, &json!(name), &json!(host))
        };
        assert_eq!(
            add(json!("svn"), "A", "").unwrap_err(),
            "Choose GitHub, GitLab or Gitea."
        );
        assert_eq!(
            add(json!("github"), " ", "").unwrap_err(),
            "Give the profile a name."
        );
        add(json!("github"), "Perso", "").unwrap();
        assert_eq!(
            add(json!("gitlab"), "perso", "").unwrap_err(),
            "A profile is already named “perso”."
        );
        assert!(add(json!("gitlab"), "B", "bad host!")
            .unwrap_err()
            .starts_with("The host is not valid"));
        assert_eq!(
            add(json!("github"), "C", "ghe.example.org").unwrap_err(),
            "Only github.com is supported for GitHub."
        );
    }
}
