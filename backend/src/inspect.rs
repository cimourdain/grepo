//! The two inspections of the GitHub tab:
//!
//! - `inspect_account`: the user's organizations and the user's teams in each;
//! - `inspect_repositories`: the repositories of which an enabled team is a code owner, and
//!   when the personal repositories are included, those the account owns (they have no team),
//!   each marked cloned (a local repository has its GitHub remote) or missing. A team that owns
//!   code in a repository must have access to it, so the repositories of the enabled teams are
//!   the candidates, and each one's CODEOWNERS file tells whether a team is named in it.

use crate::github_api::{GithubApi, GithubApiError};
use crate::github_data::{
    parse_codeowners, GithubInspection, GithubOrg, GithubTeam, RemoteRepository,
};
use crate::repositories::{locale_compare, Repository};
use chrono::{SecondsFormat, Utc};
use futures_util::{stream, StreamExt};
use std::collections::BTreeMap;
use std::path::Path;

/// How many CODEOWNERS files are read at once.
const CONCURRENCY: usize = 6;

/// Reads the user's organizations and teams.
pub async fn inspect_account(api: &GithubApi) -> Result<GithubInspection, GithubApiError> {
    let (api_orgs, teams) =
        futures_util::future::try_join(api.list_orgs(), api.list_teams()).await?;
    let mut orgs: BTreeMap<String, GithubOrg> = BTreeMap::new();
    for org in &api_orgs {
        orgs.insert(
            org.login.to_lowercase(),
            GithubOrg {
                login: org.login.clone(),
                teams: vec![],
            },
        );
    }
    for team in teams {
        orgs.entry(team.org.to_lowercase())
            .or_insert_with(|| GithubOrg {
                login: team.org.clone(),
                teams: vec![],
            })
            .teams
            .push(GithubTeam {
                slug: team.slug,
                name: team.name,
            });
    }
    let mut sorted: Vec<GithubOrg> = orgs.into_values().collect();
    sorted.sort_by(|a, b| locale_compare(&a.login, &b.login));
    for org in &mut sorted {
        org.teams.sort_by(|a, b| locale_compare(&a.name, &b.name));
    }
    // GitHub hides what the token can't see of a SAML SSO organization instead of failing.
    let sso = api.sso_organization_ids();
    let mut sso_required: Vec<String> = api_orgs
        .iter()
        .filter(|org| sso.contains(&org.id))
        .map(|org| org.login.clone())
        .collect();
    sso_required.sort_by(|a, b| locale_compare(a, b));
    Ok(GithubInspection {
        orgs: sorted,
        inspected_at: Utc::now().to_rfc3339_opts(SecondsFormat::Millis, true),
        sso_required,
    })
}

/// Marks repositories cloned or missing from the local repositories: used for a fresh inspection
/// and to bring a saved one up to date. `is_clone` tells whether a folder is still a git clone:
/// a repository cloned outside the local repositories paths stays cloned while it is.
pub fn mark_local(
    repositories: &[RemoteRepository],
    local: &[Repository],
    is_clone: &dyn Fn(&str) -> bool,
) -> Vec<RemoteRepository> {
    let mut by_name: BTreeMap<String, &Repository> = BTreeMap::new();
    for repository in local {
        if let Some(github) = &repository.github {
            by_name.insert(
                format!("{}/{}", github.org, github.name).to_lowercase(),
                repository,
            );
        }
    }
    repositories
        .iter()
        .map(|repository| {
            let mut marked = repository.clone();
            if let Some(clone) = by_name.get(&repository.full_name.to_lowercase()) {
                marked.status = "cloned".into();
                marked.local_path = clone.path.clone();
            } else if !repository.local_path.is_empty() && is_clone(&repository.local_path) {
                marked.status = "cloned".into();
            } else {
                marked.status = "missing".into();
                marked.local_path = String::new();
            }
            marked
        })
        .collect()
}

/// Whether a folder holds a git repository.
pub fn has_git_entry(path: &str) -> bool {
    Path::new(path).join(".git").exists()
}

struct Candidate {
    org: String,
    name: String,
    html_url: String,
    teams: Vec<String>,
}

/// Finds the repositories an enabled team is a code owner of, sorted by name. `teams` are the
/// enabled teams, as `org/slug` in lower case.
/// Lists the repositories in scope.
///
/// * `teams` - the enabled teams (`org/slug`): the repositories they own code in.
/// * `include_personal` - whether the repositories the account owns are listed too.
/// * `local` - the repositories found on this computer.
///
/// # Errors
///
/// A GitHub request failed.
pub async fn inspect_repositories(
    api: &GithubApi,
    teams: &[String],
    include_personal: bool,
    local: &[Repository],
) -> Result<Vec<RemoteRepository>, GithubApiError> {
    // The candidates: the repositories each team has access to.
    let lists: Vec<Result<(String, Vec<_>), GithubApiError>> = stream::iter(teams.iter().cloned())
        .map(|team| async move {
            let (org, slug) = team.split_once('/').unwrap_or((&team, ""));
            let repositories = api.list_team_repositories(org, slug).await?;
            Ok((team.clone(), repositories))
        })
        .buffered(3)
        .collect()
        .await;
    let mut candidates: BTreeMap<String, Candidate> = BTreeMap::new();
    for list in lists {
        let (team, repositories) = list?;
        for repository in repositories.into_iter().filter(|r| !r.archived) {
            let key = format!("{}/{}", repository.org, repository.name).to_lowercase();
            let entry = candidates.entry(key).or_insert_with(|| Candidate {
                org: repository.org.clone(),
                name: repository.name.clone(),
                html_url: repository.html_url.clone(),
                teams: vec![],
            });
            if !entry.teams.contains(&team) {
                entry.teams.push(team.clone());
            }
        }
    }

    // Keep those whose CODEOWNERS names one of the teams that can see it.
    let checked: Vec<Result<Option<RemoteRepository>, GithubApiError>> =
        stream::iter(candidates.into_values())
            .map(|candidate| async move {
                let Some(text) = api.codeowners(&candidate.org, &candidate.name).await? else {
                    return Ok(None);
                };
                let owners = parse_codeowners(&text);
                let mut owning: Vec<String> = candidate
                    .teams
                    .iter()
                    .filter(|team| owners.contains(&format!("@{team}")))
                    .cloned()
                    .collect();
                if owning.is_empty() {
                    return Ok(None);
                }
                owning.sort();
                Ok(Some(RemoteRepository {
                    full_name: format!("{}/{}", candidate.org, candidate.name),
                    org: candidate.org,
                    name: candidate.name,
                    html_url: candidate.html_url,
                    teams: owning,
                    status: "missing".into(),
                    local_path: String::new(),
                }))
            })
            .buffered(CONCURRENCY)
            .collect()
            .await;
    let mut found: Vec<RemoteRepository> = Vec::new();
    for result in checked {
        found.extend(result?);
    }
    if include_personal {
        for repository in api
            .list_own_repositories()
            .await?
            .into_iter()
            .filter(|r| !r.archived)
        {
            let full_name = format!("{}/{}", repository.org, repository.name);
            if found
                .iter()
                .any(|known| known.full_name.eq_ignore_ascii_case(&full_name))
            {
                continue;
            }
            found.push(RemoteRepository {
                full_name,
                org: repository.org,
                name: repository.name,
                html_url: repository.html_url,
                teams: vec![],
                status: "missing".into(),
                local_path: String::new(),
            });
        }
    }
    found.sort_by(|a, b| locale_compare(&a.full_name, &b.full_name));
    Ok(mark_local(&found, local, &has_git_entry))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::repositories::GithubRemote;
    use crate::test_support::serve;
    use serde_json::json;
    use std::sync::Arc;
    use tauri::async_runtime::block_on;

    fn local(org: &str, name: &str, path: &str) -> Repository {
        Repository {
            folder_name: name.into(),
            clean_name: String::new(),
            clean_parts: vec![],
            branch: None,
            branch_parts: vec![],
            pull_requests: vec![],
            tags: vec![],
            real_name: format!("{org}/{name}"),
            path: path.into(),
            remote_url: None,
            github: Some(GithubRemote {
                host: "github.com".into(),
                org: org.into(),
                name: name.into(),
            }),
            has_circleci: false,
        }
    }

    fn remote(full_name: &str, local_path: &str) -> RemoteRepository {
        let (org, name) = full_name.split_once('/').unwrap();
        RemoteRepository {
            org: org.into(),
            name: name.into(),
            full_name: full_name.into(),
            html_url: String::new(),
            teams: vec![],
            status: "missing".into(),
            local_path: local_path.into(),
        }
    }

    fn api(base: &str) -> GithubApi {
        GithubApi::with_base_url(Arc::new(|| Some("t".into())), base)
    }

    #[test]
    fn marks_cloned_and_missing_repositories() {
        let repositories = [
            remote("Acme/Shop", ""),
            remote("acme/gone", "/elsewhere/gone"),
            remote("acme/lost", "/elsewhere/lost"),
            remote("acme/new", ""),
        ];
        let locals = [local("acme", "shop", "/code/shop")];
        let marked = mark_local(&repositories, &locals, &|path| path == "/elsewhere/gone");
        let summary: Vec<(&str, &str)> = marked
            .iter()
            .map(|r| (r.status.as_str(), r.local_path.as_str()))
            .collect();
        assert_eq!(
            summary,
            vec![
                ("cloned", "/code/shop"),
                ("cloned", "/elsewhere/gone"),
                ("missing", ""),
                ("missing", "")
            ]
        );
    }

    #[test]
    fn inspects_the_account_sorted_with_the_sso_organizations() {
        let (base, _) = serve(|r| {
            if r.line.contains("/user/orgs") {
                (
                    200,
                    vec![(
                        "x-github-sso",
                        "partial-results; organizations=2".to_string(),
                    )],
                    json!([{"login": "zeta", "id": 1}, {"login": "Beta", "id": 2}]).to_string(),
                )
            } else {
                (
                    200,
                    vec![],
                    json!([
                        {"slug": "b", "name": "B team", "organization": {"login": "zeta"}},
                        {"slug": "a", "name": "A team", "organization": {"login": "zeta"}},
                        {"slug": "x", "name": "X", "organization": {"login": "alpha"}}
                    ])
                    .to_string(),
                )
            }
        });
        let inspection = block_on(inspect_account(&api(&base))).unwrap();
        let logins: Vec<&str> = inspection.orgs.iter().map(|o| o.login.as_str()).collect();
        assert_eq!(logins, vec!["alpha", "Beta", "zeta"]);
        let zeta = &inspection.orgs[2];
        assert_eq!(
            zeta.teams
                .iter()
                .map(|t| t.slug.as_str())
                .collect::<Vec<_>>(),
            vec!["a", "b"]
        );
        assert_eq!(inspection.sso_required, vec!["Beta"]);
        assert!(!inspection.inspected_at.is_empty());
    }

    #[test]
    fn finds_the_repositories_a_team_owns_code_in() {
        let (base, _) = serve(|r| {
            let line = &r.line;
            if line.contains("/teams/web/repos") {
                (200, vec![], json!([
                    {"name": "shop", "html_url": "u1", "archived": false, "owner": {"login": "acme"}},
                    {"name": "old", "html_url": "u2", "archived": true, "owner": {"login": "acme"}},
                    {"name": "other", "html_url": "u3", "archived": false, "owner": {"login": "acme"}},
                    {"name": "nofile", "html_url": "u4", "archived": false, "owner": {"login": "acme"}}
                ]).to_string())
            } else if line.contains("/shop/contents/") && line.contains("/.github/CODEOWNERS") {
                (200, vec![], "* @acme/web".into())
            } else if line.contains("/other/contents/") && line.contains("/.github/CODEOWNERS") {
                (200, vec![], "* @acme/someone-else".into())
            } else {
                (404, vec![], "{}".into())
            }
        });
        let found = block_on(inspect_repositories(
            &api(&base),
            &["acme/web".into()],
            false,
            &[local("acme", "shop", "/code/shop")],
        ))
        .unwrap();
        assert_eq!(found.len(), 1);
        assert_eq!(found[0].full_name, "acme/shop");
        assert_eq!(found[0].teams, vec!["acme/web"]);
        assert_eq!(
            (found[0].status.as_str(), found[0].local_path.as_str()),
            ("cloned", "/code/shop")
        );
    }

    #[test]
    fn adds_the_personal_repositories_when_included() {
        let (base, _) = serve(|r| {
            let line = &r.line;
            if line.contains("/user/repos") {
                (200, vec![], json!([
                    {"name": "dotfiles", "html_url": "p1", "archived": false, "owner": {"login": "alice"}},
                    {"name": "old-toy", "html_url": "p2", "archived": true, "owner": {"login": "alice"}},
                    {"name": "notes", "html_url": "p3", "archived": false, "owner": {"login": "alice"}}
                ]).to_string())
            } else {
                (404, vec![], "{}".into())
            }
        });
        let local = [local("alice", "dotfiles", "/code/dotfiles")];
        // No team is enabled: only the personal repositories remain.
        let found = block_on(inspect_repositories(&api(&base), &[], true, &local)).unwrap();
        let names: Vec<(&str, &str, usize)> = found
            .iter()
            .map(|r| (r.full_name.as_str(), r.status.as_str(), r.teams.len()))
            .collect();
        assert_eq!(
            names,
            [
                ("alice/dotfiles", "cloned", 0),
                ("alice/notes", "missing", 0)
            ]
        );
        // Excluded, nothing is asked: the answer is empty.
        let found = block_on(inspect_repositories(&api(&base), &[], false, &local)).unwrap();
        assert!(found.is_empty());
    }
}
