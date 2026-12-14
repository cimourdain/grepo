//! The background fetch of the pull requests: runs the saved query on "Force refresh" and, when a
//! frequency is set, at start-up, at login and on a timer; saves the result, keeps the last
//! failure for the settings page, and reports the pull requests the previous fetch lacked.

use crate::github_data::{
    new_pull_requests, PullRequestSettingsStore, PullRequestsStore, SavedPullRequests,
};
use crate::repositories::FoundPullRequest;
use chrono::{SecondsFormat, Utc};
use serde::Serialize;
use std::future::Future;
use std::pin::Pin;
use std::sync::{Arc, Mutex};
use std::time::Duration;

/// What the settings page shows of the last fetch.
#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PullRequestRefreshStatus {
    pub last_refreshed_at: String,
    pub total: u64,
    pub error: String,
    pub running: bool,
}

/// What a search answers.
pub type SearchResult = Result<(Vec<FoundPullRequest>, u64), String>;
/// Runs a search query.
pub type Search =
    Arc<dyn Fn(String) -> Pin<Box<dyn Future<Output = SearchResult> + Send>> + Send + Sync>;

/// What the refresher needs.
pub struct RefresherDependencies {
    pub settings: PullRequestSettingsStore,
    pub store: PullRequestsStore,
    pub search: Search,
    pub is_logged_in: Arc<dyn Fn() -> bool + Send + Sync>,
    /// The owner whose repositories are left out of the result (the account's login when the
    /// personal repositories are not in scope), `None` to keep everything.
    pub excluded_owner: Arc<dyn Fn() -> Option<String> + Send + Sync>,
    /// Told of the pull requests the previous fetch didn't have.
    pub on_new_pull_requests: Arc<dyn Fn(Vec<FoundPullRequest>) + Send + Sync>,
}

pub struct PullRequestsRefresher {
    deps: RefresherDependencies,
    gate: tokio::sync::Mutex<()>,
    error: Mutex<String>,
    timer: Mutex<Option<tauri::async_runtime::JoinHandle<()>>>,
}

impl PullRequestsRefresher {
    pub fn new(deps: RefresherDependencies) -> Arc<Self> {
        Arc::new(Self {
            deps,
            gate: tokio::sync::Mutex::new(()),
            error: Mutex::default(),
            timer: Mutex::default(),
        })
    }

    fn set_error(&self, message: &str) {
        if let Ok(mut error) = self.error.lock() {
            *error = message.to_string();
        }
    }

    /// The saved fetch and the last failure.
    pub fn status(&self) -> PullRequestRefreshStatus {
        let saved = self.deps.store.read();
        PullRequestRefreshStatus {
            last_refreshed_at: saved.searched_at,
            total: saved.total,
            error: self.error.lock().map(|e| e.clone()).unwrap_or_default(),
            running: self.gate.try_lock().is_err(),
        }
    }

    /// Fetches now; a call made while a fetch runs waits for it and shares its answer.
    pub async fn refresh(&self) -> PullRequestRefreshStatus {
        let Ok(_running) = self.gate.try_lock() else {
            let _wait = self.gate.lock().await;
            return self.status();
        };
        self.fetch().await;
        PullRequestRefreshStatus {
            running: false,
            ..self.status()
        }
    }

    async fn fetch(&self) {
        if !(self.deps.is_logged_in)() {
            self.set_error("You are not logged in to GitHub.");
            return;
        }
        let query = self.deps.settings.read().query;
        match (self.deps.search)(query.clone()).await {
            Ok((found, total)) => {
                // The pull requests of the account's own repositories may be out of scope.
                let excluded = (self.deps.excluded_owner)().map(|owner| owner.to_lowercase());
                let pull_requests: Vec<FoundPullRequest> = found
                    .iter()
                    .filter(|pr| excluded.as_deref() != Some(pr.org.to_lowercase().as_str()))
                    .cloned()
                    .collect();
                let total = total.saturating_sub((found.len() - pull_requests.len()) as u64);
                let previous = self.deps.store.read();
                let saved = SavedPullRequests {
                    query,
                    searched_at: Utc::now().to_rfc3339_opts(SecondsFormat::Millis, true),
                    total,
                    pull_requests: pull_requests.clone(),
                };
                if let Err(error) = self.deps.store.write(&saved) {
                    self.set_error(&error);
                    return;
                }
                self.set_error("");
                // The first fetch has nothing to compare with: everything would be new.
                let fresh = if previous.searched_at.is_empty() {
                    vec![]
                } else {
                    new_pull_requests(&previous.pull_requests, &pull_requests)
                };
                if !fresh.is_empty() {
                    (self.deps.on_new_pull_requests)(fresh);
                }
            }
            Err(message) => self.set_error(&message),
        }
    }

    /// Starts, restarts or stops the timer from the saved frequency; with one, a fetch runs now.
    pub fn reschedule(self: &Arc<Self>) {
        self.stop();
        let Some(minutes) = self.deps.settings.read().refresh_minutes.filter(|m| *m > 0) else {
            return;
        };
        let me = self.clone();
        let handle = tauri::async_runtime::spawn(async move {
            if (me.deps.is_logged_in)() {
                me.refresh().await;
            }
            loop {
                tokio::time::sleep(Duration::from_secs(minutes as u64 * 60)).await;
                if (me.deps.is_logged_in)() {
                    me.refresh().await;
                }
            }
        });
        if let Ok(mut timer) = self.timer.lock() {
            *timer = Some(handle);
        }
    }

    pub fn stop(&self) {
        if let Some(handle) = self.timer.lock().ok().and_then(|mut t| t.take()) {
            handle.abort();
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::config::ConfigLocation;
    use serde_json::json;
    use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};
    use tauri::async_runtime::block_on;

    fn found(url: &str) -> FoundPullRequest {
        FoundPullRequest {
            number: 1,
            title: "t".into(),
            url: url.into(),
            author: "a".into(),
            status: "none".into(),
            draft: false,
            org: "o".into(),
            name: "n".into(),
            repository_url: String::new(),
        }
    }

    struct Setup {
        _dir: tempfile::TempDir,
        refresher: Arc<PullRequestsRefresher>,
        store: PullRequestsStore,
        results: Arc<Mutex<Vec<SearchResult>>>,
        notified: Arc<Mutex<Vec<Vec<FoundPullRequest>>>>,
        logged_in: Arc<AtomicBool>,
        searches: Arc<AtomicUsize>,
        excluded: Arc<Mutex<Option<String>>>,
    }

    fn setup() -> Setup {
        let dir = tempfile::tempdir().unwrap();
        let location = ConfigLocation::new("/h", dir.path().to_path_buf());
        let settings = PullRequestSettingsStore::new(location.clone());
        settings.write(&json!({"query": "is:pr"})).unwrap();
        let store = PullRequestsStore::new(location);
        let results: Arc<Mutex<Vec<SearchResult>>> = Arc::default();
        let notified: Arc<Mutex<Vec<Vec<FoundPullRequest>>>> = Arc::default();
        let logged_in = Arc::new(AtomicBool::new(true));
        let searches = Arc::new(AtomicUsize::new(0));
        let excluded: Arc<Mutex<Option<String>>> = Arc::default();
        let e = excluded.clone();
        let (r, n, l, s) = (
            results.clone(),
            notified.clone(),
            logged_in.clone(),
            searches.clone(),
        );
        let refresher = PullRequestsRefresher::new(RefresherDependencies {
            settings,
            store: store.clone(),
            search: Arc::new(move |_| {
                s.fetch_add(1, Ordering::SeqCst);
                let next = r.lock().unwrap().remove(0);
                Box::pin(async move { next })
            }),
            is_logged_in: Arc::new(move || l.load(Ordering::SeqCst)),
            excluded_owner: Arc::new(move || e.lock().unwrap().clone()),
            on_new_pull_requests: Arc::new(move |fresh| n.lock().unwrap().push(fresh)),
        });
        Setup {
            _dir: dir,
            refresher,
            store,
            results,
            notified,
            logged_in,
            searches,
            excluded,
        }
    }

    #[test]
    fn saves_the_result_and_reports_it() {
        let s = setup();
        s.results.lock().unwrap().push(Ok((vec![found("u1")], 5)));
        let status = block_on(s.refresher.refresh());
        assert_eq!(
            (status.total, status.error.as_str(), status.running),
            (5, "", false)
        );
        assert!(!status.last_refreshed_at.is_empty());
        assert_eq!(s.store.read().pull_requests.len(), 1);
        assert_eq!(s.store.read().query, "is:pr");
    }

    #[test]
    fn leaves_out_the_pull_requests_of_an_excluded_owner() {
        let s = setup();
        let of = |url: &str, org: &str| FoundPullRequest {
            org: org.into(),
            ..found(url)
        };
        *s.excluded.lock().unwrap() = Some("Alice".into());
        s.results
            .lock()
            .unwrap()
            .push(Ok((vec![of("u1", "alice"), of("u2", "acme")], 2)));
        let status = block_on(s.refresher.refresh());
        let saved = s.store.read();
        assert_eq!(saved.pull_requests.len(), 1);
        assert_eq!(saved.pull_requests[0].url, "u2");
        assert_eq!(status.total, 1);

        // Nothing excluded: everything is kept.
        *s.excluded.lock().unwrap() = None;
        s.results
            .lock()
            .unwrap()
            .push(Ok((vec![of("u1", "alice"), of("u2", "acme")], 2)));
        block_on(s.refresher.refresh());
        assert_eq!(s.store.read().pull_requests.len(), 2);
    }

    #[test]
    fn the_first_fetch_notifies_nothing_then_only_the_new_ones() {
        let s = setup();
        s.results.lock().unwrap().push(Ok((vec![found("u1")], 1)));
        s.results
            .lock()
            .unwrap()
            .push(Ok((vec![found("u1"), found("u2")], 2)));
        block_on(s.refresher.refresh());
        assert!(s.notified.lock().unwrap().is_empty());
        block_on(s.refresher.refresh());
        let notified = s.notified.lock().unwrap();
        assert_eq!(notified.len(), 1);
        assert_eq!(notified[0][0].url, "u2");
    }

    #[test]
    fn a_failure_is_kept_for_the_page_and_the_previous_result_stays() {
        let s = setup();
        s.results.lock().unwrap().push(Ok((vec![found("u1")], 1)));
        s.results
            .lock()
            .unwrap()
            .push(Err("GitHub could not be reached.".into()));
        block_on(s.refresher.refresh());
        let status = block_on(s.refresher.refresh());
        assert_eq!(status.error, "GitHub could not be reached.");
        assert_eq!(status.total, 1);
        assert_eq!(s.store.read().pull_requests.len(), 1);
    }

    #[test]
    fn needs_a_login() {
        let s = setup();
        s.logged_in.store(false, Ordering::SeqCst);
        let status = block_on(s.refresher.refresh());
        assert_eq!(status.error, "You are not logged in to GitHub.");
        assert_eq!(s.searches.load(Ordering::SeqCst), 0);
    }
}
