//! Logs in to GitHub with a personal access token, to use the GitHub API.
//!
//! The token is checked against `GET /user`, then kept in the system's keyring (Secret Service,
//! Keychain, Credential Manager) when there is one; the configuration folder's `github-auth.json`
//! then holds the account's name only. Without a keyring the token is kept in that file alone,
//! readable by its owner only (mode 0600), and the page says so. The token never reaches the
//! page: it only gets the account's name.

use crate::config::ConfigLocation;
use crate::json_file::{read_json, write_json};
use serde::Serialize;
use serde_json::{json, Value};
use std::sync::Arc;
use std::time::Duration;

const API_URL: &str = "https://api.github.com";
/// What the file holds instead of a token kept in the keyring (it can't be a token: it has a colon).
const IN_KEYRING: &str = "keyring:";

/// Where a token is kept apart from the configuration folder.
pub trait Secrets: Send + Sync {
    fn set(&self, secret: &str) -> Result<(), String>;
    fn get(&self) -> Option<String>;
    fn delete(&self);
}

/// The system's keyring.
pub struct Keyring;

impl Keyring {
    fn entry() -> Result<keyring::Entry, keyring::Error> {
        keyring::Entry::new("grepo", "github-token")
    }
}

impl Secrets for Keyring {
    fn set(&self, secret: &str) -> Result<(), String> {
        let entry = Self::entry().map_err(|e| e.to_string())?;
        entry.set_password(secret).map_err(|e| e.to_string())?;
        // A keyring that takes a secret but gives it back empty is no keyring.
        match entry.get_password() {
            Ok(back) if back == secret => Ok(()),
            _ => Err("The keyring did not keep the token.".into()),
        }
    }

    fn get(&self) -> Option<String> {
        Self::entry().ok()?.get_password().ok()
    }

    fn delete(&self) {
        if let Ok(entry) = Self::entry() {
            let _ = entry.delete_credential();
        }
    }
}

/// Who is logged in.
#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct GithubLoginState {
    #[serde(rename = "loggedIn")]
    pub logged_in: bool,
    pub login: String,
    pub name: String,
    pub encrypted: bool,
}

impl GithubLoginState {
    pub fn logged_out() -> Self {
        Self {
            logged_in: false,
            login: String::new(),
            name: String::new(),
            encrypted: false,
        }
    }
}

struct Saved {
    login: String,
    name: String,
    encrypted: bool,
    token: String,
}

#[derive(Clone)]
pub struct GithubAuthStore {
    location: ConfigLocation,
    secrets: Arc<dyn Secrets>,
    api_url: String,
    client: reqwest::Client,
}

impl GithubAuthStore {
    pub fn new(location: ConfigLocation, secrets: Arc<dyn Secrets>) -> Self {
        Self::with_api_url(location, secrets, API_URL)
    }

    pub fn with_api_url(
        location: ConfigLocation,
        secrets: Arc<dyn Secrets>,
        api_url: &str,
    ) -> Self {
        Self {
            location,
            secrets,
            api_url: api_url.trim_end_matches('/').to_string(),
            client: reqwest::Client::builder()
                .user_agent("grepo")
                .timeout(Duration::from_secs(15))
                .build()
                .unwrap_or_default(),
        }
    }

    fn read(&self) -> Option<Saved> {
        let raw = read_json(&self.location.file("github-auth.json"))?;
        let token = raw["token"].as_str().filter(|t| !t.is_empty())?;
        Some(Saved {
            login: raw["login"].as_str()?.to_string(),
            name: raw["name"].as_str().unwrap_or("").to_string(),
            encrypted: raw["encrypted"] == true,
            token: token.to_string(),
        })
    }

    /// Who is logged in. A token the former app encrypted with its own key can't be read: it
    /// counts as logged out.
    pub fn state(&self) -> GithubLoginState {
        match self.read() {
            Some(saved) if self.token_of(&saved).is_some() => GithubLoginState {
                logged_in: true,
                login: saved.login,
                name: saved.name,
                encrypted: saved.encrypted,
            },
            _ => GithubLoginState::logged_out(),
        }
    }

    fn token_of(&self, saved: &Saved) -> Option<String> {
        if saved.token == IN_KEYRING {
            self.secrets.get()
        } else if saved.encrypted {
            None
        } else {
            Some(saved.token.clone())
        }
    }

    /// The saved token, for the app's own GitHub API calls; `None` when logged out.
    pub fn token(&self) -> Option<String> {
        self.token_of(&self.read()?)
    }

    /// Checks a token (untrusted) against GitHub and, when valid, saves it.
    pub async fn login(&self, token: &str) -> Result<GithubLoginState, String> {
        let trimmed = token.trim();
        if trimmed.is_empty() {
            return Err("Enter a personal access token.".into());
        }
        if !trimmed
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '_' || c == '-')
        {
            return Err("This does not look like a GitHub token.".into());
        }
        let response = self
            .client
            .get(format!("{}/user", self.api_url))
            .bearer_auth(trimmed)
            .header("Accept", "application/vnd.github+json")
            .header("X-GitHub-Api-Version", "2022-11-28")
            .send()
            .await
            .map_err(|_| "GitHub could not be reached.".to_string())?;
        if response.status().as_u16() == 401 {
            return Err("GitHub refused this token.".into());
        }
        if !response.status().is_success() {
            return Err(format!(
                "GitHub answered with the status {}.",
                response.status().as_u16()
            ));
        }
        let user: Value = response
            .json()
            .await
            .map_err(|_| "GitHub’s answer was not understood.".to_string())?;
        let login = user["login"]
            .as_str()
            .ok_or("GitHub’s answer was not understood.")?;
        let encrypted = self.secrets.set(trimmed).is_ok();
        write_json(
            &self.location.file("github-auth.json"),
            &json!({
                "login": login,
                "name": user["name"].as_str().unwrap_or(""),
                "encrypted": encrypted,
                "token": if encrypted { IN_KEYRING } else { trimmed },
            }),
            0o600,
        )?;
        Ok(self.state())
    }

    /// Forgets the saved token.
    pub fn logout(&self) -> Result<(), String> {
        self.secrets.delete();
        write_json(&self.location.file("github-auth.json"), &json!({}), 0o600)
    }
}

#[cfg(test)]
pub mod tests {
    use super::*;
    use crate::test_support::serve;
    use std::sync::Mutex;
    use tauri::async_runtime::block_on;

    /// A keyring in memory; `broken` is a system without one.
    #[derive(Default)]
    pub struct MemorySecrets {
        value: Mutex<Option<String>>,
        broken: bool,
    }

    impl MemorySecrets {
        pub fn broken() -> Self {
            Self {
                broken: true,
                ..Self::default()
            }
        }
    }

    impl Secrets for MemorySecrets {
        fn set(&self, secret: &str) -> Result<(), String> {
            if self.broken {
                return Err("no keyring".into());
            }
            *self.value.lock().unwrap() = Some(secret.to_string());
            Ok(())
        }
        fn get(&self) -> Option<String> {
            self.value.lock().unwrap().clone()
        }
        fn delete(&self) {
            *self.value.lock().unwrap() = None;
        }
    }

    fn store(base: &str, secrets: Arc<MemorySecrets>) -> (tempfile::TempDir, GithubAuthStore) {
        let dir = tempfile::tempdir().unwrap();
        let location = ConfigLocation::new("/h", dir.path().to_path_buf());
        (dir, GithubAuthStore::with_api_url(location, secrets, base))
    }

    #[test]
    fn logs_in_and_keeps_the_token_in_the_keyring() {
        let (base, received) = serve(|_| {
            (
                200,
                vec![],
                json!({"login": "me", "name": "Me"}).to_string(),
            )
        });
        let secrets = Arc::new(MemorySecrets::default());
        let (dir, store) = store(&base, secrets.clone());
        let state = block_on(store.login(" ghp_abc-1 ")).unwrap();
        assert_eq!(
            state,
            GithubLoginState {
                logged_in: true,
                login: "me".into(),
                name: "Me".into(),
                encrypted: true
            }
        );
        assert_eq!(
            received.lock().unwrap()[0].header("authorization"),
            Some("Bearer ghp_abc-1")
        );
        assert_eq!(store.token().as_deref(), Some("ghp_abc-1"));
        let file = std::fs::read_to_string(dir.path().join("github-auth.json")).unwrap();
        assert!(!file.contains("ghp_abc-1"));
        store.logout().unwrap();
        assert_eq!(store.state(), GithubLoginState::logged_out());
        assert_eq!(store.token(), None);
        assert_eq!(secrets.get(), None);
    }

    #[test]
    fn without_a_keyring_the_token_is_kept_in_the_file() {
        let (base, _) = serve(|_| (200, vec![], json!({"login": "me"}).to_string()));
        let (dir, store) = store(&base, Arc::new(MemorySecrets::broken()));
        let state = block_on(store.login("tok")).unwrap();
        assert!(!state.encrypted);
        assert_eq!(store.token().as_deref(), Some("tok"));
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            let mode = std::fs::metadata(dir.path().join("github-auth.json"))
                .unwrap()
                .permissions()
                .mode();
            assert_eq!(mode & 0o777, 0o600);
        }
        #[cfg(not(unix))]
        let _ = dir;
    }

    #[test]
    fn refuses_what_is_not_a_token() {
        let (base, _) = serve(|_| (200, vec![], "{}".into()));
        let (_dir, store) = store(&base, Arc::new(MemorySecrets::default()));
        assert_eq!(
            block_on(store.login("  ")).unwrap_err(),
            "Enter a personal access token."
        );
        assert_eq!(
            block_on(store.login("a b")).unwrap_err(),
            "This does not look like a GitHub token."
        );
        assert_eq!(
            block_on(store.login("tok")).unwrap_err(),
            "GitHub’s answer was not understood."
        );
    }

    #[test]
    fn explains_why_github_refused() {
        let (base, _) = serve(|r| {
            if r.header("authorization") == Some("Bearer bad") {
                (401, vec![], "{}".into())
            } else {
                (503, vec![], "{}".into())
            }
        });
        let (_dir, store) = store(&base, Arc::new(MemorySecrets::default()));
        assert_eq!(
            block_on(store.login("bad")).unwrap_err(),
            "GitHub refused this token."
        );
        assert_eq!(
            block_on(store.login("other")).unwrap_err(),
            "GitHub answered with the status 503."
        );
        let (_dir, unreachable) =
            self::tests::store("http://127.0.0.1:1", Arc::new(MemorySecrets::default()));
        assert_eq!(
            block_on(unreachable.login("tok")).unwrap_err(),
            "GitHub could not be reached."
        );
        assert_eq!(store.state(), GithubLoginState::logged_out());
    }

    #[test]
    fn a_token_encrypted_by_the_former_app_counts_as_logged_out() {
        let (_dir, store) = store("http://x", Arc::new(MemorySecrets::default()));
        write_json(
            &store.location.file("github-auth.json"),
            &json!({"login": "me", "name": "", "encrypted": true, "token": "c2VjcmV0"}),
            0o600,
        )
        .unwrap();
        assert_eq!(store.state(), GithubLoginState::logged_out());
        write_json(
            &store.location.file("github-auth.json"),
            &json!({"login": "me", "name": "", "encrypted": false, "token": "plain"}),
            0o600,
        )
        .unwrap();
        assert_eq!(store.token().as_deref(), Some("plain"));
        assert!(store.state().logged_in);
    }
}
