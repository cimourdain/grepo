//! What the app knows of a local repository: the scan of the local repositories folders, the
//! reading of a repository's git remote and branch, the clean names and tags the rules give, and
//! `repositories.json`, the last inspection.

use crate::config::ConfigLocation;
use crate::images::ImageLoader;
use crate::json_file::{read_json, write_typed};
use crate::rules::{apply_naming_rules, clean_text_of, tags_of, NamePart, RepoRules, TagSubject};
use chrono::{SecondsFormat, Utc};
use fancy_regex::Regex;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::cmp::Ordering;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::LazyLock;

/// How many levels of folders are searched under a local repositories path.
pub const MAX_DEPTH: usize = 3;
const SKIPPED_FOLDERS: [&str; 6] = ["node_modules", ".cache", ".venv", "venv", "dist", "target"];

/// The GitHub repository a git remote points to.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct GithubRemote {
    pub host: String,
    pub org: String,
    pub name: String,
}

/// An open pull request of a repository.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct PullRequest {
    pub number: u64,
    pub title: String,
    pub url: String,
    pub draft: bool,
}

/// A repository found in the local repositories folders.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Repository {
    pub folder_name: String,
    #[serde(default)]
    pub clean_name: String,
    #[serde(default)]
    pub clean_parts: Vec<NamePart>,
    #[serde(default)]
    pub branch: Option<String>,
    #[serde(default)]
    pub branch_parts: Vec<NamePart>,
    #[serde(default)]
    pub pull_requests: Vec<PullRequest>,
    #[serde(default)]
    pub tags: Vec<String>,
    pub real_name: String,
    pub path: String,
    #[serde(default)]
    pub remote_url: Option<String>,
    #[serde(default)]
    pub github: Option<GithubRemote>,
    #[serde(default)]
    pub has_circleci: bool,
}

/// The repositories saved by the last inspection.
#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RepositoryInventory {
    pub repositories: Vec<Repository>,
    pub scanned_paths: Vec<String>,
    pub scanned_at: String,
}

/// Compares two texts the way a person sorts names (without the case, then with it).
pub fn locale_compare(a: &str, b: &str) -> Ordering {
    a.to_lowercase()
        .cmp(&b.to_lowercase())
        .then_with(|| b.cmp(a))
}

/// Writes the clean name of a repository: dashes and underscores become spaces, and each word
/// starts with a capital letter.
pub fn clean_repository_name(folder_name: &str) -> String {
    folder_name
        .split(|c: char| c == '-' || c == '_' || c.is_whitespace())
        .filter(|word| !word.is_empty())
        .map(|word| {
            let mut chars = word.chars();
            chars
                .next()
                .map_or(String::new(), |f| f.to_uppercase().chain(chars).collect())
        })
        .collect::<Vec<_>>()
        .join(" ")
}

static SCP_REMOTE: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(r"^(?:[\w.-]+@)?([\w.-]+):(?!//)([^/]+)/(.+?)(?:\.git)?/?$").unwrap()
});
static STANDARD_REMOTE: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(r"^(?:https?|ssh|git)://(?:[^@/]+@)?([\w.-]+)(?::\d+)?/([^/]+)/(.+?)(?:\.git)?/?$")
        .unwrap()
});

/// The git provider a remote's host belongs to, from its name.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum GitProvider {
    Github,
    Gitlab,
    Gitea,
    /// A host that isn't identified: its pages are still reached the common way.
    Other,
}

/// What a git remote URL says of the repository: its host and its path on the host.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct GitRemote {
    pub host: String,
    /// The repository's path on the host, `org/name` (more segments for GitLab's subgroups).
    pub path: String,
    pub provider: GitProvider,
}

/// Identifies the provider of a host: `github`, `gitlab`, `gitea` (and its forks Forgejo and
/// Codeberg) in its name.
pub fn provider_of_host(host: &str) -> GitProvider {
    let host = host.to_lowercase();
    if host.contains("github") {
        GitProvider::Github
    } else if host.contains("gitlab") {
        GitProvider::Gitlab
    } else if ["gitea", "forgejo", "codeberg"]
        .iter()
        .any(|name| host.contains(name))
    {
        GitProvider::Gitea
    } else {
        GitProvider::Other
    }
}

/// Splits a git remote URL (SCP-like or standard) into its host, first path segment and rest.
fn split_remote(url: &str) -> Option<(String, String, String)> {
    let url = url.trim();
    let captures = match STANDARD_REMOTE.captures(url) {
        Ok(Some(found)) => found,
        _ => SCP_REMOTE.captures(url).ok()??,
    };
    let (host, org, name) = (
        captures.get(1)?.as_str(),
        captures.get(2)?.as_str(),
        captures.get(3)?.as_str(),
    );
    if host.is_empty() || org.is_empty() || name.is_empty() {
        return None;
    }
    Some((host.to_lowercase(), org.into(), name.into()))
}

/// Reads a git remote URL, on any host.
pub fn parse_git_remote(url: &str) -> Option<GitRemote> {
    let (host, org, name) = split_remote(url)?;
    Some(GitRemote {
        provider: provider_of_host(&host),
        path: format!("{org}/{name}"),
        host,
    })
}

/// The web address of the repository a remote points to.
pub fn git_remote_url_of(remote: &GitRemote) -> String {
    format!("https://{}/{}", remote.host, remote.path)
}

/// Reads a git remote URL as a GitHub repository; `None` when the remote isn't on a GitHub host.
pub fn parse_github_remote(url: &str) -> Option<GithubRemote> {
    let (host, org, name) = split_remote(url)?;
    if provider_of_host(&host) != GitProvider::Github {
        return None;
    }
    Some(GithubRemote { host, org, name })
}

/// The CircleCI pipelines address of a GitHub repository.
pub fn circleci_url_of(github: &GithubRemote) -> String {
    format!(
        "https://app.circleci.com/pipelines/github/{}/{}",
        github.org, github.name
    )
}

/// Finds the `origin` remote's URL in a git configuration (the first remote with a URL when
/// there is no `origin`).
pub fn origin_url_of(config: &str) -> Option<String> {
    let mut remotes: Vec<(String, Option<String>)> = Vec::new();
    let mut current: Option<usize> = None;
    for line in config.lines() {
        let trimmed = line.trim();
        if let Some(section) = trimmed.strip_prefix('[').and_then(|s| s.strip_suffix(']')) {
            let name = section
                .strip_prefix("remote")
                .filter(|rest| rest.starts_with(char::is_whitespace))
                .and_then(|rest| rest.trim().strip_prefix('"')?.strip_suffix('"'));
            current = name.map(|name| {
                remotes.push((name.to_string(), None));
                remotes.len() - 1
            });
            continue;
        }
        let Some(index) = current else { continue };
        if let Some(value) = trimmed.strip_prefix("url") {
            let value = value.trim_start();
            if let Some(url) = value.strip_prefix('=') {
                if remotes[index].1.is_none() && !url.trim().is_empty() {
                    remotes[index].1 = Some(url.trim().to_string());
                }
            }
        }
    }
    remotes
        .iter()
        .find(|(name, url)| name == "origin" && url.is_some())
        .or_else(|| remotes.iter().find(|(_, url)| url.is_some()))
        .and_then(|(_, url)| url.clone())
}

/// The branch a `HEAD` file names, `None` when it is detached.
pub fn branch_of_head(head: &str) -> Option<String> {
    let rest = head
        .trim()
        .strip_prefix("ref:")?
        .trim_start()
        .strip_prefix("refs/heads/")?;
    let branch = rest.trim_end();
    (!branch.is_empty()).then(|| branch.to_string())
}

/// Reads the checked-out branch from `.git/HEAD`, following a worktree's `.git` file; `None`
/// when detached or unreadable.
pub fn read_current_branch(path: &str) -> Option<String> {
    let mut git_dir = Path::new(path).join(".git");
    if let Ok(text) = fs::read_to_string(&git_dir) {
        let pointer = text.lines().find_map(|line| {
            line.trim()
                .strip_prefix("gitdir:")
                .map(|p| p.trim().to_string())
        });
        if let Some(pointer) = pointer {
            let pointer = PathBuf::from(pointer);
            git_dir = if pointer.is_absolute() {
                pointer
            } else {
                Path::new(path).join(pointer)
            };
        }
    }
    branch_of_head(&fs::read_to_string(git_dir.join("HEAD")).ok()?)
}

fn is_directory(path: &Path) -> bool {
    fs::metadata(path).is_ok_and(|m| m.is_dir())
}

/// Reads a repository's folder.
pub fn read_repository(path: &Path, folder_name: &str) -> Repository {
    let remote_url = fs::read_to_string(path.join(".git").join("config"))
        .ok()
        .and_then(|config| origin_url_of(&config));
    let github = remote_url.as_deref().and_then(parse_github_remote);
    let clean = clean_repository_name(folder_name);
    Repository {
        folder_name: folder_name.into(),
        clean_name: clean.clone(),
        clean_parts: vec![NamePart::Text { text: clean }],
        branch: None,
        branch_parts: vec![],
        pull_requests: vec![],
        tags: vec![],
        real_name: github.as_ref().map_or_else(
            || folder_name.to_string(),
            |g| format!("{}/{}", g.org, g.name),
        ),
        path: path.to_string_lossy().into_owned(),
        remote_url,
        github,
        has_circleci: is_directory(&path.join(".circleci")),
    }
}

/// Finds the git repositories under the local repositories paths, up to `MAX_DEPTH` levels.
pub fn scan_repositories(roots: &[String]) -> Result<RepositoryInventory, String> {
    let missing: Vec<String> = roots
        .iter()
        .filter(|root| !is_directory(Path::new(root)))
        .map(|root| format!("“{root}” is not a folder that exists."))
        .collect();
    if !missing.is_empty() {
        return Err(missing.join(" "));
    }
    let mut repositories: Vec<Repository> = Vec::new();
    let mut seen: Vec<PathBuf> = Vec::new();

    fn visit(folder: &Path, depth: usize, found: &mut Vec<Repository>, seen: &mut Vec<PathBuf>) {
        let Ok(read) = fs::read_dir(folder) else {
            return;
        };
        let mut entries: Vec<String> = read
            .filter_map(|e| e.ok()?.file_name().into_string().ok())
            .collect();
        entries.sort_by(|a, b| locale_compare(a, b));
        for entry in entries {
            if entry.starts_with('.') || SKIPPED_FOLDERS.contains(&entry.as_str()) {
                continue;
            }
            let path = folder.join(&entry);
            if !is_directory(&path) {
                continue;
            }
            if path.join(".git").exists() {
                if !seen.contains(&path) {
                    found.push(read_repository(&path, &entry));
                    seen.push(path);
                }
            } else if depth < MAX_DEPTH {
                visit(&path, depth + 1, found, seen);
            }
        }
    }
    for root in roots {
        visit(Path::new(root), 1, &mut repositories, &mut seen);
    }
    repositories.sort_by(|a, b| {
        locale_compare(&a.clean_name, &b.clean_name).then_with(|| locale_compare(&a.path, &b.path))
    });
    Ok(RepositoryInventory {
        repositories,
        scanned_paths: roots.to_vec(),
        scanned_at: Utc::now().to_rfc3339_opts(SecondsFormat::Millis, true),
    })
}

/// Saves the repositories the last inspection found.
#[derive(Clone)]
pub struct RepositoryStore {
    location: ConfigLocation,
}

impl RepositoryStore {
    pub fn new(location: ConfigLocation) -> Self {
        Self { location }
    }

    /// The saved inventory; an empty one before the first inspection.
    pub fn read(&self) -> RepositoryInventory {
        let raw = read_json(&self.location.file("repositories.json")).unwrap_or(Value::Null);
        let repositories = raw["repositories"]
            .as_array()
            .map(|list| {
                list.iter()
                    .filter_map(|r| serde_json::from_value(r.clone()).ok())
                    .collect()
            })
            .unwrap_or_default();
        let scanned_paths = match (&raw["scannedPaths"], &raw["scannedPath"]) {
            (Value::Array(list), _) => list
                .iter()
                .filter_map(|p| p.as_str().map(str::to_string))
                .collect(),
            // A file written before several paths were allowed holds one, `scannedPath`.
            (_, Value::String(path)) if !path.is_empty() => vec![path.clone()],
            _ => vec![],
        };
        RepositoryInventory {
            repositories,
            scanned_paths,
            scanned_at: raw["scannedAt"].as_str().unwrap_or("").to_string(),
        }
    }

    pub fn write(&self, inventory: &RepositoryInventory) -> Result<(), String> {
        write_typed(&self.location.file("repositories.json"), inventory, 0o644)
    }
}

/// A pull request a search found.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FoundPullRequest {
    pub number: u64,
    pub title: String,
    pub url: String,
    pub author: String,
    pub status: String,
    pub draft: bool,
    pub org: String,
    pub name: String,
    pub repository_url: String,
}

/// A found pull request with its repository's clean name and tags.
#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ListedPullRequest {
    #[serde(flatten)]
    pub found: FoundPullRequest,
    pub name_parts: Vec<NamePart>,
    pub tags: Vec<String>,
    /// The git profile it was fetched with (set by the command that lists it).
    pub profile: String,
}

fn with_images(parts: Vec<NamePart>, images: &ImageLoader) -> Vec<NamePart> {
    parts
        .into_iter()
        .map(|part| match part {
            NamePart::Image { path, remote, .. } => {
                let src = images.load(&path, remote == Some(true));
                NamePart::Image { path, remote, src }
            }
            text => text,
        })
        .collect()
}

/// The pull requests of a repository, from the found ones.
pub fn pull_requests_of(found: &[FoundPullRequest], org: &str, name: &str) -> Vec<PullRequest> {
    found
        .iter()
        .filter(|pr| pr.org.eq_ignore_ascii_case(org) && pr.name.eq_ignore_ascii_case(name))
        .map(|pr| PullRequest {
            number: pr.number,
            title: pr.title.clone(),
            url: pr.url.clone(),
            draft: pr.draft,
        })
        .collect()
}

/// Gives each repository its clean name, current branch, tags and open pull requests, from the
/// rules, on every read.
pub fn decorate_inventory(
    inventory: RepositoryInventory,
    rules: &RepoRules,
    images: &ImageLoader,
    branch_of: &dyn Fn(&str) -> Option<String>,
    pull_requests: &[FoundPullRequest],
) -> RepositoryInventory {
    let repositories = inventory
        .repositories
        .into_iter()
        .map(|repository| {
            let clean_parts = with_images(
                apply_naming_rules(&repository.folder_name, &rules.naming_rules, true),
                images,
            );
            let branch = branch_of(&repository.path);
            let branch_parts = match &branch {
                None => vec![],
                Some(name) => {
                    with_images(apply_naming_rules(name, &rules.branch_rules, false), images)
                }
            };
            let tags = tags_of(
                &TagSubject {
                    folder_name: &repository.folder_name,
                    real_name: &repository.real_name,
                    path: &repository.path,
                    org: repository.github.as_ref().map(|g| g.org.as_str()),
                    branch: branch.as_deref(),
                },
                &rules.tag_rules,
            );
            Repository {
                clean_name: clean_text_of(&clean_parts),
                clean_parts,
                pull_requests: repository
                    .github
                    .as_ref()
                    .map(|g| pull_requests_of(pull_requests, &g.org, &g.name))
                    .unwrap_or_default(),
                branch,
                branch_parts,
                tags,
                ..repository
            }
        })
        .collect();
    RepositoryInventory {
        repositories,
        ..inventory
    }
}

/// Gives pull requests their repository's clean name and tags.
pub fn decorate_pull_requests(
    found: &[FoundPullRequest],
    local: &[Repository],
    rules: &RepoRules,
    images: &ImageLoader,
) -> Vec<ListedPullRequest> {
    found
        .iter()
        .map(|pr| {
            let repository = local.iter().find(|candidate| {
                candidate.github.as_ref().is_some_and(|g| {
                    g.org.eq_ignore_ascii_case(&pr.org) && g.name.eq_ignore_ascii_case(&pr.name)
                })
            });
            let folder_name = repository.map_or(pr.name.as_str(), |r| r.folder_name.as_str());
            let real_name = format!("{}/{}", pr.org, pr.name);
            let tags = tags_of(
                &TagSubject {
                    folder_name,
                    real_name: &real_name,
                    path: repository.map_or("", |r| r.path.as_str()),
                    org: Some(&pr.org),
                    branch: repository.and_then(|r| r.branch.as_deref()),
                },
                &rules.tag_rules,
            );
            ListedPullRequest {
                found: pr.clone(),
                name_parts: with_images(
                    apply_naming_rules(folder_name, &rules.naming_rules, true),
                    images,
                ),
                tags,
                profile: String::new(),
            }
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::rules::{NamingRule, TagRule};

    fn git_repo(folder: &Path, remote: Option<&str>) {
        fs::create_dir_all(folder.join(".git")).unwrap();
        fs::write(folder.join(".git/HEAD"), "ref: refs/heads/main\n").unwrap();
        if let Some(url) = remote {
            fs::write(
                folder.join(".git/config"),
                format!("[core]\n\tbare = false\n[remote \"origin\"]\n\turl = {url}\n"),
            )
            .unwrap();
        }
    }

    fn no_images() -> ImageLoader {
        ImageLoader::new("/home/me", None)
    }

    #[test]
    fn identifies_the_git_provider_and_builds_the_address() {
        let remote = |url: &str| parse_git_remote(url).unwrap();
        assert_eq!(
            remote("git@github.com:o/r.git").provider,
            GitProvider::Github
        );
        let gitlab = remote("https://gitlab.example.com/group/sub/r.git");
        assert_eq!(gitlab.provider, GitProvider::Gitlab);
        assert_eq!(
            git_remote_url_of(&gitlab),
            "https://gitlab.example.com/group/sub/r"
        );
        assert_eq!(
            remote("ssh://git@gitea.io:2222/o/r").provider,
            GitProvider::Gitea
        );
        assert_eq!(
            remote("git@codeberg.org:o/r.git").provider,
            GitProvider::Gitea
        );
        let other = remote("git@bitbucket.org:o/r.git");
        assert_eq!(other.provider, GitProvider::Other);
        assert_eq!(git_remote_url_of(&other), "https://bitbucket.org/o/r");
        assert!(parse_git_remote("not a remote").is_none());
        assert!(parse_github_remote("git@gitlab.com:o/r.git").is_none());
    }

    #[test]
    fn writes_a_clean_name() {
        assert_eq!(
            clean_repository_name("shop-checkout_payment"),
            "Shop Checkout Payment"
        );
        assert_eq!(clean_repository_name("--a  b"), "A B");
    }

    #[test]
    fn reads_github_remotes() {
        let remote = |url: &str| parse_github_remote(url).map(|g| (g.host, g.org, g.name));
        let expected = Some((
            "github.com".to_string(),
            "org".to_string(),
            "repo".to_string(),
        ));
        assert_eq!(remote("git@github.com:org/repo.git"), expected);
        assert_eq!(remote("https://github.com/org/repo"), expected);
        assert_eq!(remote("ssh://git@github.com/org/repo.git"), expected);
        assert_eq!(remote("https://user@GitHub.com:443/org/repo/"), expected);
        assert_eq!(remote("git@gitlab.com:org/repo.git"), None);
        assert_eq!(remote("/local/path"), None);
        let enterprise = parse_github_remote("git@github.example.org:team/api.git").unwrap();
        assert_eq!(
            git_remote_url_of(&parse_git_remote("git@github.example.org:team/api.git").unwrap()),
            "https://github.example.org/team/api"
        );
        assert_eq!(
            circleci_url_of(&enterprise),
            "https://app.circleci.com/pipelines/github/team/api"
        );
    }

    #[test]
    fn finds_the_origin_remote() {
        let config =
            "[remote \"upstream\"]\n\turl = a\n[remote \"origin\"]\n\turl = b\n\turl = c\n";
        assert_eq!(origin_url_of(config).as_deref(), Some("b"));
        assert_eq!(
            origin_url_of("[remote \"x\"]\n url=z").as_deref(),
            Some("z")
        );
        assert_eq!(origin_url_of("[core]\n\turl = no\n"), None);
    }

    #[test]
    fn reads_the_branch_of_a_head() {
        assert_eq!(
            branch_of_head("ref: refs/heads/feature/x\n").as_deref(),
            Some("feature/x")
        );
        assert_eq!(branch_of_head("0123abc\n"), None);
        assert_eq!(branch_of_head("ref: refs/tags/v1"), None);
    }

    #[test]
    fn follows_a_worktree_to_its_head() {
        let dir = tempfile::tempdir().unwrap();
        let real = dir.path().join("real-git");
        fs::create_dir_all(&real).unwrap();
        fs::write(real.join("HEAD"), "ref: refs/heads/wt\n").unwrap();
        let tree = dir.path().join("tree");
        fs::create_dir_all(&tree).unwrap();
        fs::write(tree.join(".git"), format!("gitdir: {}\n", real.display())).unwrap();
        assert_eq!(
            read_current_branch(tree.to_str().unwrap()).as_deref(),
            Some("wt")
        );
        assert_eq!(
            read_current_branch(dir.path().join("none").to_str().unwrap()),
            None
        );
    }

    #[test]
    fn scans_repositories_to_a_depth_and_skips_ignored_folders() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path();
        git_repo(
            &root.join("shop-web"),
            Some("git@github.com:acme/shop-web.git"),
        );
        git_repo(&root.join("team/api"), None);
        git_repo(&root.join("a/b/c/too-deep"), None);
        git_repo(&root.join("node_modules/pkg"), None);
        git_repo(&root.join(".hidden/repo"), None);
        fs::create_dir_all(root.join("shop-web/.circleci")).unwrap();
        let inventory = scan_repositories(&[root.to_string_lossy().into_owned()]).unwrap();
        let names: Vec<&str> = inventory
            .repositories
            .iter()
            .map(|r| r.folder_name.as_str())
            .collect();
        assert_eq!(names, vec!["api", "shop-web"]);
        let shop = &inventory.repositories[1];
        assert_eq!(shop.real_name, "acme/shop-web");
        assert!(shop.has_circleci);
        assert_eq!(shop.clean_name, "Shop Web");
        assert!(!inventory.scanned_at.is_empty());
    }

    #[test]
    fn a_missing_folder_is_reported() {
        let error = scan_repositories(&["/nonexistent/folder".into()]).unwrap_err();
        assert_eq!(error, "“/nonexistent/folder” is not a folder that exists.");
    }

    #[test]
    fn the_store_reads_what_it_wrote_and_the_former_format() {
        let dir = tempfile::tempdir().unwrap();
        let location = ConfigLocation::new("/h", dir.path().to_path_buf());
        let store = RepositoryStore::new(location.clone());
        assert_eq!(store.read(), RepositoryInventory::default());
        git_repo(&dir.path().join("repos/x"), None);
        let inventory =
            scan_repositories(&[dir.path().join("repos").to_string_lossy().into_owned()]).unwrap();
        store.write(&inventory).unwrap();
        assert_eq!(store.read(), inventory);
        crate::json_file::write_json(
            &location.file("repositories.json"),
            &serde_json::json!({"scannedPath": "/old", "repositories": [{"nope": 1}]}),
            0o644,
        )
        .unwrap();
        let old = store.read();
        assert_eq!(old.scanned_paths, vec!["/old"]);
        assert!(old.repositories.is_empty());
    }

    #[test]
    fn decorates_with_names_branch_tags_and_pull_requests() {
        let dir = tempfile::tempdir().unwrap();
        git_repo(
            &dir.path().join("shop-web"),
            Some("git@github.com:acme/shop-web.git"),
        );
        let inventory = scan_repositories(&[dir.path().to_string_lossy().into_owned()]).unwrap();
        let rules = RepoRules {
            naming_rules: vec![NamingRule {
                search: "^shop".into(),
                kind: "text".into(),
                value: "mall".into(),
            }],
            tag_rules: vec![TagRule {
                search: "^main$".into(),
                tags: vec!["trunk".into()],
                target: "branch".into(),
            }],
            ..Default::default()
        };
        let found = vec![FoundPullRequest {
            number: 7,
            title: "Fix".into(),
            url: "https://github.com/acme/shop-web/pull/7".into(),
            author: "me".into(),
            status: "success".into(),
            draft: false,
            org: "ACME".into(),
            name: "shop-web".into(),
            repository_url: String::new(),
        }];
        let decorated = decorate_inventory(
            inventory,
            &rules,
            &no_images(),
            &read_current_branch,
            &found,
        );
        let repository = &decorated.repositories[0];
        assert_eq!(repository.clean_name, "Mall Web");
        assert_eq!(repository.branch.as_deref(), Some("main"));
        assert_eq!(repository.tags, vec!["trunk"]);
        assert_eq!(repository.pull_requests.len(), 1);
        let listed = decorate_pull_requests(&found, &decorated.repositories, &rules, &no_images());
        assert_eq!(listed[0].tags, vec!["trunk"]);
        assert_eq!(
            listed[0].name_parts,
            vec![NamePart::Text {
                text: "Mall Web".into()
            }]
        );
    }

    #[test]
    fn git_is_not_needed_to_read_a_repository() {
        // The scan reads `.git/config` itself: no git process is started.
        let dir = tempfile::tempdir().unwrap();
        git_repo(dir.path(), Some("https://github.com/o/r.git"));
        let repository = read_repository(dir.path(), "r");
        assert_eq!(repository.github.unwrap().name, "r");
    }
}
