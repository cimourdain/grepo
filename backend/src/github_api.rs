//! The few GitHub REST and GraphQL calls Grepo needs, with the saved token: the user's
//! organizations and teams, the repositories of a team, a repository's CODEOWNERS file and the
//! pull requests of a search query.

use crate::github_data::status_of;
use crate::repositories::FoundPullRequest;
use serde_json::{json, Value};
use std::collections::BTreeSet;
use std::sync::{Arc, Mutex};
use std::time::Duration;

const API_URL: &str = "https://api.github.com";
const PER_PAGE: usize = 100;
/// A safety limit on the pages of one list.
const MAX_PAGES: usize = 30;
const TIMEOUT: Duration = Duration::from_secs(30);
/// Where GitHub looks for CODEOWNERS, in order.
const CODEOWNERS_PATHS: [&str; 3] = [".github/CODEOWNERS", "CODEOWNERS", "docs/CODEOWNERS"];

/// A failed GitHub call: what the page shows.
#[derive(Debug, Clone, PartialEq)]
pub struct GithubApiError {
    pub message: String,
    /// The HTTP status, 0 when GitHub couldn't be reached.
    pub status: u16,
}

impl GithubApiError {
    fn new(message: impl Into<String>, status: u16) -> Self {
        Self {
            message: message.into(),
            status,
        }
    }
}

impl std::fmt::Display for GithubApiError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str(&self.message)
    }
}

/// A team of the user.
#[derive(Debug, Clone, PartialEq)]
pub struct ApiTeam {
    pub org: String,
    pub slug: String,
    pub name: String,
}

/// A repository, as far as Grepo reads it.
#[derive(Debug, Clone, PartialEq)]
pub struct ApiRepository {
    pub org: String,
    pub name: String,
    pub html_url: String,
    pub archived: bool,
}

/// An organization of the user.
#[derive(Debug, Clone, PartialEq)]
pub struct ApiOrg {
    pub login: String,
    pub id: u64,
}

/// Gives the saved token, `None` when logged out.
pub type TokenSource = Arc<dyn Fn() -> Option<String> + Send + Sync>;

pub struct GithubApi {
    client: reqwest::Client,
    token: TokenSource,
    base_url: String,
    /// The organizations whose results GitHub left out of the lists read so far, because the
    /// token isn't authorized for their SAML single sign-on (`X-GitHub-SSO: partial-results`).
    sso_organization_ids: Mutex<BTreeSet<u64>>,
}

impl GithubApi {
    pub fn new(token: TokenSource) -> Self {
        Self::with_base_url(token, API_URL)
    }

    pub fn with_base_url(token: TokenSource, base_url: &str) -> Self {
        Self {
            client: reqwest::Client::builder()
                .user_agent("grepo")
                .timeout(TIMEOUT)
                .build()
                .unwrap_or_default(),
            token,
            base_url: base_url.trim_end_matches('/').to_string(),
            sso_organization_ids: Mutex::default(),
        }
    }

    pub fn sso_organization_ids(&self) -> BTreeSet<u64> {
        self.sso_organization_ids
            .lock()
            .map(|ids| ids.clone())
            .unwrap_or_default()
    }

    /// Calls the API; a 404 is returned, other failures are errors.
    async fn request(
        &self,
        path: &str,
        accept: &str,
        body: Option<String>,
    ) -> Result<reqwest::Response, GithubApiError> {
        let token = (self.token)()
            .ok_or_else(|| GithubApiError::new("You are not logged in to GitHub.", 401))?;
        let url = format!("{}{path}", self.base_url);
        let builder = if body.is_some() {
            self.client.post(url)
        } else {
            self.client.get(url)
        };
        let builder = builder
            .bearer_auth(token)
            .header("Accept", accept)
            .header("X-GitHub-Api-Version", "2022-11-28");
        let builder = match body {
            Some(text) => builder
                .header("Content-Type", "application/json")
                .body(text),
            None => builder,
        };
        let response = builder
            .send()
            .await
            .map_err(|_| GithubApiError::new("GitHub could not be reached.", 0))?;
        let status = response.status().as_u16();
        if response.status().is_success() || status == 404 {
            return Ok(response);
        }
        if status == 401 {
            return Err(GithubApiError::new("GitHub refused the token.", 401));
        }
        let detail = response
            .json::<Value>()
            .await
            .ok()
            .and_then(|body| body["message"].as_str().map(str::to_string))
            .unwrap_or_default();
        let hint = if status == 403 {
            " The token may lack a scope (read:org, repo), be missing the organization’s SSO authorization, or hit the rate limit."
        } else {
            ""
        };
        let detail = if detail.is_empty() {
            String::new()
        } else {
            format!(": {detail}")
        };
        Err(GithubApiError::new(
            format!("GitHub answered {status}{detail}.{hint}"),
            status,
        ))
    }

    /// Reads every page of a list.
    async fn list(&self, path: &str) -> Result<Vec<Value>, GithubApiError> {
        let mut items: Vec<Value> = Vec::new();
        for page in 1..=MAX_PAGES {
            let separator = if path.contains('?') { '&' } else { '?' };
            let response = self
                .request(
                    &format!("{path}{separator}per_page={PER_PAGE}&page={page}"),
                    "application/vnd.github+json",
                    None,
                )
                .await?;
            if response.status().as_u16() == 404 {
                return Err(GithubApiError::new("GitHub could not find it (404).", 404));
            }
            self.note_sso(&response);
            let batch: Vec<Value> = response
                .json()
                .await
                .map_err(|_| GithubApiError::new("GitHub’s answer was not understood.", 0))?;
            let count = batch.len();
            items.extend(batch);
            if count < PER_PAGE {
                break;
            }
        }
        Ok(items)
    }

    /// Remembers the organizations a response says it left out for lack of SSO authorization.
    fn note_sso(&self, response: &reqwest::Response) {
        let header = response
            .headers()
            .get("x-github-sso")
            .and_then(|v| v.to_str().ok())
            .unwrap_or("");
        let ids = header.split("organizations=").nth(1);
        if let (true, Some(ids), Ok(mut known)) = (
            header.starts_with("partial-results"),
            ids,
            self.sso_organization_ids.lock(),
        ) {
            for id in ids
                .split(|c: char| !c.is_ascii_digit() && c != ',')
                .next()
                .unwrap_or("")
                .split(',')
            {
                if let Ok(id) = id.parse() {
                    known.insert(id);
                }
            }
        }
    }

    /// The user's organizations.
    pub async fn list_orgs(&self) -> Result<Vec<ApiOrg>, GithubApiError> {
        Ok(self
            .list("/user/orgs")
            .await?
            .iter()
            .filter_map(|org| {
                Some(ApiOrg {
                    login: org["login"].as_str()?.to_string(),
                    id: org["id"].as_u64()?,
                })
            })
            .collect())
    }

    /// The teams the user belongs to, in every organization (needs the `read:org` scope).
    pub async fn list_teams(&self) -> Result<Vec<ApiTeam>, GithubApiError> {
        Ok(self
            .list("/user/teams")
            .await?
            .iter()
            .filter_map(|team| {
                Some(ApiTeam {
                    org: team["organization"]["login"].as_str()?.to_string(),
                    slug: team["slug"].as_str()?.to_string(),
                    name: team["name"].as_str()?.to_string(),
                })
            })
            .collect())
    }

    /// The repositories the user owns, outside any organization (the personal ones).
    pub async fn list_own_repositories(&self) -> Result<Vec<ApiRepository>, GithubApiError> {
        Ok(self
            .list("/user/repos?affiliation=owner")
            .await?
            .iter()
            .filter_map(|repository| {
                Some(ApiRepository {
                    org: repository["owner"]["login"].as_str()?.to_string(),
                    name: repository["name"].as_str()?.to_string(),
                    html_url: repository["html_url"].as_str().unwrap_or("").to_string(),
                    archived: repository["archived"] == true,
                })
            })
            .collect())
    }

    /// The repositories a team has access to.
    pub async fn list_team_repositories(
        &self,
        org: &str,
        slug: &str,
    ) -> Result<Vec<ApiRepository>, GithubApiError> {
        let path = format!("/orgs/{}/teams/{}/repos", encode(org), encode(slug));
        Ok(self
            .list(&path)
            .await?
            .iter()
            .filter_map(|repository| {
                Some(ApiRepository {
                    org: repository["owner"]["login"].as_str()?.to_string(),
                    name: repository["name"].as_str()?.to_string(),
                    html_url: repository["html_url"].as_str().unwrap_or("").to_string(),
                    archived: repository["archived"] == true,
                })
            })
            .collect())
    }

    /// Searches pull requests with a GitHub search query (the same syntax as the website's),
    /// through GraphQL, which gives the author and the checks' state with each result. It uses
    /// GitHub's advanced issue search, which understands `AND`, `OR` and parentheses.
    ///
    /// Returns the first 50 results and how many there are in all.
    pub async fn search_pull_requests(
        &self,
        query: &str,
    ) -> Result<(Vec<FoundPullRequest>, u64), GithubApiError> {
        let graphql = "query($q: String!) { search(query: $q, type: ISSUE_ADVANCED, first: 50) {
          issueCount
          nodes { ... on PullRequest {
            number title url isDraft author { login }
            repository { name url owner { login } }
            commits(last: 1) { nodes { commit { statusCheckRollup { state } } } }
          } }
        } }";
        let body = json!({ "query": graphql, "variables": { "q": query } }).to_string();
        let response = self
            .request("/graphql", "application/vnd.github+json", Some(body))
            .await?;
        if response.status().as_u16() == 404 {
            return Err(GithubApiError::new("GitHub could not find it (404).", 404));
        }
        let body: Value = response
            .json()
            .await
            .map_err(|_| GithubApiError::new("GitHub’s answer was not understood.", 0))?;
        if let Some(first) = body["errors"].as_array().and_then(|errors| errors.first()) {
            let message = first["message"].as_str().unwrap_or("");
            return Err(GithubApiError::new(
                format!("GitHub refused the search: {message}"),
                422,
            ));
        }
        let search = &body["data"]["search"];
        let mut found = Vec::new();
        for node in search["nodes"].as_array().into_iter().flatten() {
            let (Some(number), repository) = (
                node["number"].as_u64().filter(|n| *n > 0),
                &node["repository"],
            ) else {
                continue;
            };
            if !repository.is_object() {
                continue;
            }
            found.push(FoundPullRequest {
                number,
                title: node["title"].as_str().unwrap_or("").to_string(),
                url: node["url"].as_str().unwrap_or("").to_string(),
                author: node["author"]["login"].as_str().unwrap_or("").to_string(),
                status: status_of(
                    node["commits"]["nodes"][0]["commit"]["statusCheckRollup"]["state"].as_str(),
                )
                .to_string(),
                draft: node["isDraft"] == true,
                org: repository["owner"]["login"]
                    .as_str()
                    .unwrap_or("")
                    .to_string(),
                name: repository["name"].as_str().unwrap_or("").to_string(),
                repository_url: repository["url"].as_str().unwrap_or("").to_string(),
            });
        }
        let total = search["issueCount"].as_u64().unwrap_or(found.len() as u64);
        Ok((found, total))
    }

    /// Reads a repository's CODEOWNERS file; `None` when the repository has none.
    pub async fn codeowners(
        &self,
        org: &str,
        name: &str,
    ) -> Result<Option<String>, GithubApiError> {
        for path in CODEOWNERS_PATHS {
            let url = format!("/repos/{}/{}/contents/{path}", encode(org), encode(name));
            let response = self
                .request(&url, "application/vnd.github.raw+json", None)
                .await?;
            if response.status().as_u16() != 404 {
                return response
                    .text()
                    .await
                    .map(Some)
                    .map_err(|_| GithubApiError::new("GitHub’s answer was not understood.", 0));
            }
        }
        Ok(None)
    }
}

fn encode(part: &str) -> String {
    url::form_urlencoded::byte_serialize(part.as_bytes())
        .collect::<String>()
        .replace('+', "%20")
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::test_support::{serve, Answer, Received};
    use tauri::async_runtime::block_on;

    fn api(base: &str) -> GithubApi {
        GithubApi::with_base_url(Arc::new(|| Some("tok".to_string())), base)
    }

    fn ok(body: Value) -> Answer {
        (200, vec![], body.to_string())
    }

    #[test]
    fn sends_the_token_and_reads_the_orgs() {
        let (base, received) = serve(|_| ok(json!([{"login": "acme", "id": 5}])));
        let orgs = block_on(api(&base).list_orgs()).unwrap();
        assert_eq!(
            orgs,
            vec![ApiOrg {
                login: "acme".into(),
                id: 5
            }]
        );
        let request = received.lock().unwrap()[0].clone();
        assert_eq!(request.line, "GET /user/orgs?per_page=100&page=1 HTTP/1.1");
        assert_eq!(request.header("authorization"), Some("Bearer tok"));
        assert_eq!(request.header("x-github-api-version"), Some("2022-11-28"));
    }

    #[test]
    fn reads_every_page_of_a_list() {
        let full: Vec<Value> = (0..100)
            .map(|i| json!({"login": format!("o{i}"), "id": i}))
            .collect();
        let (base, received) = serve(move |request: &Received| {
            if request.line.contains("page=1 ") {
                ok(Value::Array(full.clone()))
            } else {
                ok(json!([{"login": "last", "id": 999}]))
            }
        });
        let orgs = block_on(api(&base).list_orgs()).unwrap();
        assert_eq!(orgs.len(), 101);
        assert_eq!(received.lock().unwrap().len(), 2);
    }

    #[test]
    fn notes_the_organizations_needing_sso() {
        let (base, _) = serve(|_| {
            (
                200,
                vec![(
                    "x-github-sso",
                    "partial-results; organizations=12,34".to_string(),
                )],
                "[]".into(),
            )
        });
        let client = api(&base);
        block_on(client.list_orgs()).unwrap();
        assert_eq!(
            client
                .sso_organization_ids()
                .into_iter()
                .collect::<Vec<_>>(),
            vec![12, 34]
        );
    }

    #[test]
    fn explains_the_failures() {
        let (base, _) = serve(|r| match r.line.as_str() {
            l if l.contains("/user/orgs") => (401, vec![], "{}".into()),
            l if l.contains("/user/teams") => (403, vec![], json!({"message": "Nope"}).to_string()),
            _ => (500, vec![], "{}".into()),
        });
        let client = api(&base);
        assert_eq!(
            block_on(client.list_orgs()).unwrap_err().message,
            "GitHub refused the token."
        );
        let forbidden = block_on(client.list_teams()).unwrap_err();
        assert!(forbidden.message.starts_with("GitHub answered 403: Nope."));
        assert!(forbidden.message.contains("rate limit"));
        assert_eq!(
            block_on(client.list_team_repositories("o", "t"))
                .unwrap_err()
                .message,
            "GitHub answered 500."
        );
        let logged_out = GithubApi::with_base_url(Arc::new(|| None), &base);
        assert_eq!(
            block_on(logged_out.list_orgs()).unwrap_err().message,
            "You are not logged in to GitHub."
        );
        let unreachable =
            GithubApi::with_base_url(Arc::new(|| Some("t".into())), "http://127.0.0.1:1");
        assert_eq!(
            block_on(unreachable.list_orgs()).unwrap_err().message,
            "GitHub could not be reached."
        );
    }

    #[test]
    fn reads_the_teams_and_their_repositories() {
        let (base, received) = serve(|r| {
            if r.line.contains("/user/teams") {
                ok(json!([{"slug": "web", "name": "Web", "organization": {"login": "acme"}}]))
            } else {
                ok(
                    json!([{"name": "shop", "html_url": "u", "archived": true, "owner": {"login": "acme"}}]),
                )
            }
        });
        let client = api(&base);
        let teams = block_on(client.list_teams()).unwrap();
        assert_eq!(
            teams,
            vec![ApiTeam {
                org: "acme".into(),
                slug: "web".into(),
                name: "Web".into()
            }]
        );
        let repositories = block_on(client.list_team_repositories("ac me", "we/b")).unwrap();
        assert!(repositories[0].archived);
        assert!(received.lock().unwrap()[1]
            .line
            .starts_with("GET /orgs/ac%20me/teams/we%2Fb/repos?"));
    }

    #[test]
    fn searches_pull_requests_through_graphql() {
        let (base, received) = serve(|_| {
            ok(json!({"data": {"search": {"issueCount": 7, "nodes": [
                {"number": 3, "title": "Fix", "url": "https://github.com/acme/shop/pull/3", "isDraft": true,
                 "author": {"login": "me"},
                 "repository": {"name": "shop", "url": "https://github.com/acme/shop", "owner": {"login": "acme"}},
                 "commits": {"nodes": [{"commit": {"statusCheckRollup": {"state": "FAILURE"}}}]}},
                {},
                null
            ]}}}))
        });
        let (found, total) = block_on(api(&base).search_pull_requests("is:pr")).unwrap();
        assert_eq!(total, 7);
        assert_eq!(found.len(), 1);
        assert_eq!(
            (
                found[0].status.as_str(),
                found[0].draft,
                found[0].author.as_str()
            ),
            ("failure", true, "me")
        );
        let request = received.lock().unwrap()[0].clone();
        assert!(request.line.starts_with("POST /graphql"));
        assert_eq!(
            serde_json::from_str::<Value>(&request.body).unwrap()["variables"]["q"],
            "is:pr"
        );
    }

    #[test]
    fn a_refused_search_says_why() {
        let (base, _) = serve(|_| ok(json!({"errors": [{"message": "bad query"}]})));
        let error = block_on(api(&base).search_pull_requests("x")).unwrap_err();
        assert_eq!(error.message, "GitHub refused the search: bad query");
    }

    #[test]
    fn looks_for_the_codeowners_file_in_its_places() {
        let (base, received) = serve(|r| {
            if r.line.contains("/contents/CODEOWNERS ") {
                (200, vec![], "* @acme/web".into())
            } else {
                (404, vec![], "{}".into())
            }
        });
        let text = block_on(api(&base).codeowners("acme", "shop")).unwrap();
        assert_eq!(text.as_deref(), Some("* @acme/web"));
        assert_eq!(received.lock().unwrap().len(), 2);
        let (base, _) = serve(|_| (404, vec![], "{}".into()));
        assert_eq!(block_on(api(&base).codeowners("a", "b")).unwrap(), None);
    }
}
