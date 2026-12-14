//! What the GitHub tab and the pull requests share: the organizations and teams inspected, the
//! repositories a team owns, the pull request search results and settings, their files, and the
//! pure helpers on them.

use crate::config::ConfigLocation;
use crate::json_file::{read_json, write_json, write_typed};
use crate::repositories::FoundPullRequest;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};

/// The pull requests query a first start uses.
pub const DEFAULT_PULL_REQUESTS_QUERY: &str = "is:pr (review-requested:@me OR author:@me) state:open archived:false sort:updated-desc -draft:true status:success -review:approved";
/// The longest a search query is.
pub const MAX_QUERY_LENGTH: usize = 500;
/// The limits of the pull request refresh frequency (minutes).
pub const REFRESH_MINUTES_RANGE: (i64, i64) = (1, 1440);

/// A team of an organization.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct GithubTeam {
    pub slug: String,
    pub name: String,
}

/// An organization and the user's teams in it.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct GithubOrg {
    pub login: String,
    pub teams: Vec<GithubTeam>,
}

/// What an account inspection found.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GithubInspection {
    pub orgs: Vec<GithubOrg>,
    #[serde(default)]
    pub inspected_at: String,
    #[serde(default)]
    pub sso_required: Vec<String>,
}

/// What the user disabled, as lower case `org` and `org/team` keys, and whether the account's own
/// repositories are in scope too.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GithubSelection {
    pub disabled_orgs: Vec<String>,
    pub disabled_teams: Vec<String>,
    /// Whether the personal repositories (those the account owns, outside any organization) are
    /// in the scope of the repositories inspection and of the pull requests fetch.
    #[serde(default = "include_personal_by_default")]
    pub include_personal: bool,
}

/// What a selection without a choice has: the personal repositories are included.
fn include_personal_by_default() -> bool {
    true
}

impl Default for GithubSelection {
    fn default() -> Self {
        Self {
            disabled_orgs: vec![],
            disabled_teams: vec![],
            include_personal: true,
        }
    }
}

/// The saved inspection and the selection.
#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct GithubOrgsView {
    pub inspection: Option<GithubInspection>,
    pub selection: GithubSelection,
}

/// A repository an enabled team owns code in.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RemoteRepository {
    pub org: String,
    pub name: String,
    pub full_name: String,
    pub html_url: String,
    pub teams: Vec<String>,
    /// `cloned` or `missing`.
    pub status: String,
    pub local_path: String,
}

/// The key of a team: `org/slug` in lower case.
pub fn team_key(org: &str, slug: &str) -> String {
    format!("{org}/{slug}").to_lowercase()
}

/// Reads what the user disabled (untrusted).
pub fn parse_selection(value: &Value) -> GithubSelection {
    let strings = |list: &Value| -> Vec<String> {
        let mut out: Vec<String> = Vec::new();
        for item in list
            .as_array()
            .into_iter()
            .flatten()
            .filter_map(Value::as_str)
        {
            let lower = item.to_lowercase();
            if !out.contains(&lower) {
                out.push(lower);
            }
        }
        out
    };
    GithubSelection {
        disabled_orgs: strings(&value["disabledOrgs"]),
        disabled_teams: strings(&value["disabledTeams"]),
        include_personal: value["includePersonal"].as_bool().unwrap_or(true),
    }
}

/// The teams to inspect: those of the organizations and teams not disabled.
pub fn enabled_teams(inspection: &GithubInspection, selection: &GithubSelection) -> Vec<String> {
    let mut keys = Vec::new();
    for org in &inspection.orgs {
        if selection.disabled_orgs.contains(&org.login.to_lowercase()) {
            continue;
        }
        for team in &org.teams {
            let key = team_key(&org.login, &team.slug);
            if !selection.disabled_teams.contains(&key) {
                keys.push(key);
            }
        }
    }
    keys
}

/// Lists the owners a CODEOWNERS file names, in lower case.
pub fn parse_codeowners(text: &str) -> Vec<String> {
    let mut owners: Vec<String> = Vec::new();
    for raw in text.lines() {
        let line = strip_comment(raw).trim().to_string();
        // The first word is the file pattern; the others are owners.
        for word in line.split_whitespace().skip(1) {
            let owner = word.to_lowercase();
            if !owners.contains(&owner) {
                owners.push(owner);
            }
        }
    }
    owners
}

/// Removes a `#` comment: from a `#` at the start or after a space.
fn strip_comment(line: &str) -> &str {
    let mut previous_is_space = true;
    for (index, c) in line.char_indices() {
        if c == '#' && previous_is_space {
            return &line[..index];
        }
        previous_is_space = c.is_whitespace();
    }
    line
}

/// The status of a pull request's checks.
pub fn status_of(state: Option<&str>) -> &'static str {
    match state {
        Some("SUCCESS") => "success",
        Some("FAILURE") => "failure",
        Some("ERROR") => "error",
        Some("PENDING" | "EXPECTED") => "pending",
        _ => "none",
    }
}

/// Reads a search query (untrusted); `None` when it is empty or too long.
pub fn parse_query(query: &Value) -> Option<String> {
    let trimmed = query.as_str()?.trim();
    (!trimmed.is_empty() && trimmed.encode_utf16().count() <= MAX_QUERY_LENGTH)
        .then(|| trimmed.to_string())
}

/// The pull requests of the last fetch that the previous one didn't have (by address).
pub fn new_pull_requests(
    previous: &[FoundPullRequest],
    current: &[FoundPullRequest],
) -> Vec<FoundPullRequest> {
    current
        .iter()
        .filter(|c| !previous.iter().any(|p| p.url == c.url))
        .cloned()
        .collect()
}

/// The repositories (lower case `org/name`) some pull requests are in.
pub fn repository_keys(pull_requests: &[FoundPullRequest]) -> Vec<String> {
    let mut keys: Vec<String> = Vec::new();
    for pr in pull_requests {
        let key = format!("{}/{}", pr.org, pr.name).to_lowercase();
        if !keys.contains(&key) {
            keys.push(key);
        }
    }
    keys
}

/// The title and body of the notification of new pull requests.
pub fn notification_of(pull_requests: &[FoundPullRequest]) -> (String, String) {
    let mut repositories: Vec<String> = Vec::new();
    let mut seen: Vec<String> = Vec::new();
    for pr in pull_requests {
        let name = format!("{}/{}", pr.org, pr.name);
        if !seen.contains(&name.to_lowercase()) {
            seen.push(name.to_lowercase());
            repositories.push(name);
        }
    }
    let shown = repositories
        .iter()
        .take(3)
        .cloned()
        .collect::<Vec<_>>()
        .join(", ");
    let more = if repositories.len() > 3 {
        format!(" and {} more", repositories.len() - 3)
    } else {
        String::new()
    };
    let count = pull_requests.len();
    let plural = if count == 1 { "" } else { "s" };
    (
        format!("New pull request{plural}"),
        format!("{count} new pull request{plural} in {shown}{more}"),
    )
}

/// The address of the Repos page filtered on repositories.
pub fn repositories_route(keys: &[String]) -> String {
    let joined = keys.join(",");
    let encoded: String = url::form_urlencoded::byte_serialize(joined.as_bytes())
        .collect::<String>()
        .replace('+', "%20");
    format!("/repos?repos={encoded}")
}

/// What the Pull Requests tab's search saved.
#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SavedPullRequests {
    pub query: String,
    pub searched_at: String,
    pub total: u64,
    pub pull_requests: Vec<FoundPullRequest>,
}

/// The background fetch's query and frequency.
#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PullRequestSettings {
    pub query: String,
    pub refresh_minutes: Option<i64>,
}

fn parse_minutes(value: &Value) -> Option<i64> {
    let number = match value {
        Value::Number(n) => n.as_f64(),
        Value::String(text) if !text.is_empty() => text.trim().parse::<f64>().ok(),
        _ => None,
    }?;
    number.is_finite().then(|| number.round() as i64)
}

/// Reads the pull request settings (untrusted).
pub fn parse_pull_request_settings(value: &Value) -> PullRequestSettings {
    PullRequestSettings {
        query: parse_query(&value["query"]).unwrap_or_else(|| DEFAULT_PULL_REQUESTS_QUERY.into()),
        refresh_minutes: parse_minutes(&value["refreshMinutes"]),
    }
}

/// Checks the pull request settings before they are saved; empty when they are valid.
pub fn validate_pull_request_settings(query: &Value, minutes: Option<i64>) -> String {
    if parse_query(query).is_none() {
        return "Type a search query (500 characters at most).".into();
    }
    match minutes {
        Some(m) if m < REFRESH_MINUTES_RANGE.0 || m > REFRESH_MINUTES_RANGE.1 => format!(
            "The frequency is between {} and {} minutes, or empty for none.",
            REFRESH_MINUTES_RANGE.0, REFRESH_MINUTES_RANGE.1
        ),
        _ => String::new(),
    }
}

/// `github-orgs.json`: the last account inspection and what the user disabled.
#[derive(Clone)]
pub struct GithubOrgsStore {
    location: ConfigLocation,
}

impl GithubOrgsStore {
    pub fn new(location: ConfigLocation) -> Self {
        Self { location }
    }

    pub fn read(&self) -> GithubOrgsView {
        let raw = read_json(&self.location.file("github-orgs.json")).unwrap_or(Value::Null);
        let inspection = raw["inspection"]
            .get("orgs")
            .filter(|orgs| orgs.is_array())
            .and_then(|_| {
                serde_json::from_value::<GithubInspection>(raw["inspection"].clone()).ok()
            });
        GithubOrgsView {
            inspection,
            selection: parse_selection(&raw["selection"]),
        }
    }

    fn write(&self, view: &GithubOrgsView) -> Result<(), String> {
        write_json(
            &self.location.file("github-orgs.json"),
            &json!({ "inspection": view.inspection, "selection": view.selection }),
            0o644,
        )
    }

    pub fn save_inspection(&self, inspection: GithubInspection) -> Result<GithubOrgsView, String> {
        let view = GithubOrgsView {
            inspection: Some(inspection),
            ..self.read()
        };
        self.write(&view)?;
        Ok(view)
    }

    pub fn save_selection(&self, selection: &Value) -> Result<(), String> {
        self.write(&GithubOrgsView {
            selection: parse_selection(selection),
            ..self.read()
        })
    }

    pub fn clear(&self) -> Result<(), String> {
        self.write(&GithubOrgsView {
            inspection: None,
            selection: GithubSelection::default(),
        })
    }
}

/// `github-repositories.json`: the last repositories inspection.
#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SavedRepositories {
    pub repositories: Vec<RemoteRepository>,
    pub inspected_at: String,
}

#[derive(Clone)]
pub struct GithubRepositoriesStore {
    location: ConfigLocation,
}

impl GithubRepositoriesStore {
    pub fn new(location: ConfigLocation) -> Self {
        Self { location }
    }

    pub fn read(&self) -> SavedRepositories {
        let raw = read_json(&self.location.file("github-repositories.json")).unwrap_or(Value::Null);
        SavedRepositories {
            repositories: raw["repositories"]
                .as_array()
                .map(|list| {
                    list.iter()
                        .filter_map(|r| serde_json::from_value(r.clone()).ok())
                        .collect()
                })
                .unwrap_or_default(),
            inspected_at: raw["inspectedAt"].as_str().unwrap_or("").to_string(),
        }
    }

    pub fn write(&self, saved: &SavedRepositories) -> Result<(), String> {
        write_typed(
            &self.location.file("github-repositories.json"),
            saved,
            0o644,
        )
    }

    pub fn clear(&self) -> Result<(), String> {
        self.write(&SavedRepositories::default())
    }
}

/// `github-pull-requests.json`: the result of the last background fetch.
#[derive(Clone)]
pub struct PullRequestsStore {
    location: ConfigLocation,
}

impl PullRequestsStore {
    pub fn new(location: ConfigLocation) -> Self {
        Self { location }
    }

    pub fn read(&self) -> SavedPullRequests {
        let raw =
            read_json(&self.location.file("github-pull-requests.json")).unwrap_or(Value::Null);
        SavedPullRequests {
            query: raw["query"].as_str().unwrap_or("").to_string(),
            searched_at: raw["searchedAt"].as_str().unwrap_or("").to_string(),
            total: raw["total"].as_u64().unwrap_or(0),
            pull_requests: raw["pullRequests"]
                .as_array()
                .map(|list| {
                    list.iter()
                        .filter_map(|p| serde_json::from_value(p.clone()).ok())
                        .collect()
                })
                .unwrap_or_default(),
        }
    }

    pub fn write(&self, saved: &SavedPullRequests) -> Result<(), String> {
        write_typed(
            &self.location.file("github-pull-requests.json"),
            saved,
            0o644,
        )
    }

    pub fn clear(&self) -> Result<(), String> {
        self.write(&SavedPullRequests::default())
    }
}

/// `github-pull-request-settings.json`.
#[derive(Clone)]
pub struct PullRequestSettingsStore {
    location: ConfigLocation,
}

impl PullRequestSettingsStore {
    pub fn new(location: ConfigLocation) -> Self {
        Self { location }
    }

    pub fn read(&self) -> PullRequestSettings {
        parse_pull_request_settings(
            &read_json(&self.location.file("github-pull-request-settings.json"))
                .unwrap_or(Value::Null),
        )
    }

    /// Saves settings (untrusted), refusing invalid ones.
    pub fn write(&self, value: &Value) -> Result<(), String> {
        let settings = parse_pull_request_settings(value);
        let problem = validate_pull_request_settings(&value["query"], settings.refresh_minutes);
        if !problem.is_empty() {
            return Err(problem);
        }
        write_typed(
            &self.location.file("github-pull-request-settings.json"),
            &settings,
            0o644,
        )
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn found(org: &str, name: &str, url: &str) -> FoundPullRequest {
        FoundPullRequest {
            number: 1,
            title: "t".into(),
            url: url.into(),
            author: "a".into(),
            status: "none".into(),
            draft: false,
            org: org.into(),
            name: name.into(),
            repository_url: String::new(),
        }
    }

    fn location() -> (tempfile::TempDir, ConfigLocation) {
        let dir = tempfile::tempdir().unwrap();
        let location = ConfigLocation::new("/h", dir.path().to_path_buf());
        (dir, location)
    }

    #[test]
    fn the_personal_repositories_are_included_unless_the_selection_says_otherwise() {
        assert!(parse_selection(&json!({})).include_personal);
        assert!(parse_selection(&json!({"includePersonal": "no"})).include_personal);
        assert!(!parse_selection(&json!({"includePersonal": false})).include_personal);
        assert!(GithubSelection::default().include_personal);
        let saved: GithubSelection =
            serde_json::from_value(json!({"disabledOrgs": [], "disabledTeams": []})).unwrap();
        assert!(saved.include_personal);
        assert_eq!(
            serde_json::to_value(GithubSelection::default()).unwrap()["includePersonal"],
            json!(true)
        );
    }

    #[test]
    fn the_enabled_teams_leave_out_what_is_disabled() {
        let team = |slug: &str| GithubTeam {
            slug: slug.into(),
            name: slug.into(),
        };
        let inspection = GithubInspection {
            orgs: vec![
                GithubOrg {
                    login: "Acme".into(),
                    teams: vec![team("web"), team("api")],
                },
                GithubOrg {
                    login: "Other".into(),
                    teams: vec![team("x")],
                },
            ],
            inspected_at: String::new(),
            sso_required: vec![],
        };
        let selection =
            parse_selection(&json!({"disabledOrgs": ["OTHER"], "disabledTeams": ["acme/API", 3]}));
        assert_eq!(enabled_teams(&inspection, &selection), vec!["acme/web"]);
    }

    #[test]
    fn reads_the_owners_of_a_codeowners_file() {
        let text = "# all\n* @Acme/web @me # trailing\n\n/docs/ @acme/docs\nlonely\n/a#b @x\n";
        assert_eq!(
            parse_codeowners(text),
            vec!["@acme/web", "@me", "@acme/docs", "@x"]
        );
    }

    #[test]
    fn maps_the_checks_state() {
        assert_eq!(status_of(Some("SUCCESS")), "success");
        assert_eq!(status_of(Some("EXPECTED")), "pending");
        assert_eq!(status_of(Some("ERROR")), "error");
        assert_eq!(status_of(Some("x")), "none");
        assert_eq!(status_of(None), "none");
    }

    #[test]
    fn checks_a_query() {
        assert_eq!(parse_query(&json!("  is:pr ")).as_deref(), Some("is:pr"));
        assert_eq!(parse_query(&json!("")), None);
        assert_eq!(parse_query(&json!("x".repeat(501))), None);
        assert_eq!(parse_query(&json!(1)), None);
    }

    #[test]
    fn finds_the_new_pull_requests_and_words_the_notification() {
        let old = vec![found("a", "x", "u1")];
        let now = vec![
            found("a", "x", "u1"),
            found("A", "y", "u2"),
            found("b", "z", "u3"),
        ];
        let fresh = new_pull_requests(&old, &now);
        assert_eq!(fresh.len(), 2);
        assert_eq!(repository_keys(&fresh), vec!["a/y", "b/z"]);
        assert_eq!(
            notification_of(&fresh),
            (
                "New pull requests".to_string(),
                "2 new pull requests in A/y, b/z".to_string()
            )
        );
        let one = notification_of(&fresh[..1]);
        assert_eq!(
            one,
            (
                "New pull request".to_string(),
                "1 new pull request in A/y".to_string()
            )
        );
        let many: Vec<_> = (0..5)
            .map(|i| found("o", &format!("r{i}"), &format!("u{i}")))
            .collect();
        assert!(notification_of(&many)
            .1
            .ends_with("o/r0, o/r1, o/r2 and 2 more"));
        assert_eq!(
            repositories_route(&["a/b".into(), "c/d".into()]),
            "/repos?repos=a%2Fb%2Cc%2Fd"
        );
    }

    #[test]
    fn the_pull_request_settings_are_checked() {
        let (_dir, location) = location();
        let store = PullRequestSettingsStore::new(location);
        assert_eq!(store.read().query, DEFAULT_PULL_REQUESTS_QUERY);
        assert_eq!(store.read().refresh_minutes, None);
        store
            .write(&json!({"query": "is:pr", "refreshMinutes": "15"}))
            .unwrap();
        assert_eq!(
            store.read(),
            PullRequestSettings {
                query: "is:pr".into(),
                refresh_minutes: Some(15)
            }
        );
        assert!(store.write(&json!({"query": " "})).is_err());
        assert!(store
            .write(&json!({"query": "q", "refreshMinutes": 2000}))
            .unwrap_err()
            .contains("1440"));
        assert_eq!(store.read().refresh_minutes, Some(15));
    }

    #[test]
    fn the_stores_read_back_what_they_saved_and_clear() {
        let (_dir, location) = location();
        let orgs = GithubOrgsStore::new(location.clone());
        assert_eq!(orgs.read().inspection, None);
        let inspection = GithubInspection {
            orgs: vec![GithubOrg {
                login: "Acme".into(),
                teams: vec![],
            }],
            inspected_at: "now".into(),
            sso_required: vec![],
        };
        orgs.save_inspection(inspection.clone()).unwrap();
        orgs.save_selection(&json!({"disabledOrgs": ["x"]}))
            .unwrap();
        assert_eq!(orgs.read().inspection, Some(inspection));
        assert_eq!(orgs.read().selection.disabled_orgs, vec!["x"]);
        orgs.clear().unwrap();
        assert_eq!(orgs.read().inspection, None);

        let repositories = GithubRepositoriesStore::new(location.clone());
        let saved = SavedRepositories {
            repositories: vec![RemoteRepository {
                org: "a".into(),
                name: "b".into(),
                full_name: "a/b".into(),
                html_url: "u".into(),
                teams: vec![],
                status: "missing".into(),
                local_path: String::new(),
            }],
            inspected_at: "t".into(),
        };
        repositories.write(&saved).unwrap();
        assert_eq!(repositories.read(), saved);
        repositories.clear().unwrap();
        assert!(repositories.read().repositories.is_empty());

        let pull_requests = PullRequestsStore::new(location);
        let saved = SavedPullRequests {
            query: "q".into(),
            searched_at: "t".into(),
            total: 3,
            pull_requests: vec![found("a", "b", "u")],
        };
        pull_requests.write(&saved).unwrap();
        assert_eq!(pull_requests.read(), saved);
        pull_requests.clear().unwrap();
        assert_eq!(pull_requests.read(), SavedPullRequests::default());
    }
}
