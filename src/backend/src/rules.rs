//! The rules of Settings → Repos, and the functions applying them:
//!
//! - **Naming rules** build a repository's clean name. Each rule is a regular expression
//!   (case-insensitive) searched in the folder name and replaced by a text (`$1`… are the
//!   expression's groups) or by an image, a local file or one at an `https:` address. Rules
//!   apply in order, each on the result of the previous one; then dashes and underscores
//!   separate the words, each starting with a capital letter.
//! - **Tag rules** give tags: a rule whose expression matches its target (the repository's
//!   name, `org/name`, org, local path or branch) gives all of its tags.

use crate::config::ConfigLocation;
use crate::json_file::{read_json, write_typed};
use crate::jsre::{compile_insensitive, compile_rule, is_match, replace_first, replace_first_with};
use serde::{Deserialize, Serialize};
use serde_json::{json, Map, Value};

/// The longest a rule's search or value is.
const MAX_FIELD_LENGTH: usize = 300;
/// The widest a tag's border is.
const TAG_BORDER_MAX_WIDTH: u64 = 5;
const IMAGE_START: char = '\u{E000}';
const IMAGE_END: char = '\u{E001}';

/// What a tag rule's query can be tested on.
pub const TAG_RULE_TARGETS: [&str; 5] = ["name", "org-name", "org", "path", "branch"];

/// A naming rule.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct NamingRule {
    pub search: String,
    /// `text`, `image` (a local file) or `remote-image` (an `https:` address).
    #[serde(rename = "type")]
    pub kind: String,
    pub value: String,
}

/// A tag rule.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct TagRule {
    pub search: String,
    pub tags: Vec<String>,
    pub target: String,
}

/// Both kinds of rules.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct RepoRules {
    pub naming_rules: Vec<NamingRule>,
    pub branch_rules: Vec<NamingRule>,
    pub tag_rules: Vec<TagRule>,
    /// The styles chosen for tags, by tag.
    pub tag_styles: Map<String, Value>,
}

/// A piece of a clean name: a text, or an image (`src` is the data URL, `None` when it can't be read).
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(tag = "type", rename_all = "lowercase")]
pub enum NamePart {
    Text {
        text: String,
    },
    Image {
        path: String,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        remote: Option<bool>,
        #[serde(default)]
        src: Option<String>,
    },
}

/// Tells whether a value is an address a remote image can be downloaded from.
pub fn is_remote_image_url(value: &str) -> bool {
    url::Url::parse(value).is_ok_and(|url| url.scheme() == "https")
}

fn truncated(text: &str) -> String {
    text.chars().take(MAX_FIELD_LENGTH).collect()
}

fn object_of(value: &Value) -> Map<String, Value> {
    value.as_object().cloned().unwrap_or_default()
}

fn parse_target(rule: &Map<String, Value>) -> String {
    match rule.get("target").and_then(Value::as_str) {
        Some(target) if TAG_RULE_TARGETS.contains(&target) => target.to_string(),
        // A rule saved with the former `includeOrg` checkbox keeps its meaning.
        _ if rule.get("includeOrg") == Some(&Value::Bool(true)) => "org-name".into(),
        _ => "name".into(),
    }
}

fn parse_naming_rules(value: &Value) -> Vec<NamingRule> {
    let Some(list) = value.as_array() else {
        return vec![];
    };
    list.iter()
        .filter_map(|raw| {
            let search = raw.get("search")?.as_str()?;
            let value = raw.get("value")?.as_str()?;
            let kind = raw
                .get("type")
                .and_then(Value::as_str)
                .filter(|kind| matches!(*kind, "image" | "remote-image"))
                .unwrap_or("text");
            Some(NamingRule {
                search: truncated(search),
                kind: kind.into(),
                value: truncated(value),
            })
        })
        .collect()
}

/// Cleans a list of tags: trimmed, no empty one, no duplicate.
pub fn normalize_tags(tags: &Value) -> Vec<String> {
    let mut seen: Vec<String> = Vec::new();
    for tag in tags
        .as_array()
        .into_iter()
        .flatten()
        .filter_map(Value::as_str)
    {
        let trimmed: String = tag.trim().chars().take(40).collect();
        if !tag.trim().is_empty() && !seen.contains(&trimmed) {
            seen.push(trimmed);
        }
    }
    seen
}

fn is_hex_color(value: &Value) -> Option<String> {
    let text = value.as_str()?;
    let digits = text.strip_prefix('#')?;
    (digits.len() == 6 && digits.chars().all(|c| c.is_ascii_hexdigit()))
        .then(|| text.to_uppercase())
}

fn parse_tag_style(value: &Value) -> Map<String, Value> {
    let raw = object_of(value);
    let mut style = Map::new();
    for part in ["background", "text", "borderColor"] {
        if let Some(color) = raw.get(part).and_then(is_hex_color) {
            style.insert(part.into(), json!(color));
        }
    }
    if let Some(width) = raw.get("borderWidth").and_then(Value::as_f64) {
        if width.fract() == 0.0 && width > 0.0 {
            style.insert(
                "borderWidth".into(),
                json!((width as u64).min(TAG_BORDER_MAX_WIDTH)),
            );
        }
    }
    style
}

/// Reads the tag styles; `colors` is the former format (a background by tag).
fn parse_tag_styles(styles: &Value, colors: &Value) -> Map<String, Value> {
    let entries: Vec<(String, Value)> = if styles.is_object() {
        object_of(styles).into_iter().collect()
    } else {
        object_of(colors)
            .into_iter()
            .map(|(tag, bg)| (tag, json!({ "background": bg })))
            .collect()
    };
    entries
        .into_iter()
        .map(|(tag, style)| (tag, parse_tag_style(&style)))
        .filter(|(_, style)| !style.is_empty())
        .map(|(tag, style)| (tag, Value::Object(style)))
        .collect()
}

/// Normalizes rules read from a file or sent by the page.
pub fn parse_repo_rules(value: &Value) -> RepoRules {
    let raw = object_of(value);
    let get = |key: &str| raw.get(key).cloned().unwrap_or(Value::Null);
    let tag_rules = get("tagRules")
        .as_array()
        .map(|list| {
            list.iter()
                .filter_map(|rule| {
                    let object = rule.as_object()?;
                    let search = object.get("search")?.as_str()?;
                    Some(TagRule {
                        search: truncated(search),
                        tags: normalize_tags(object.get("tags").unwrap_or(&Value::Null)),
                        target: parse_target(object),
                    })
                })
                .collect()
        })
        .unwrap_or_default();
    RepoRules {
        naming_rules: parse_naming_rules(&get("namingRules")),
        branch_rules: parse_naming_rules(&get("branchRules")),
        tag_rules,
        tag_styles: parse_tag_styles(&get("tagStyles"), &get("tagColors")),
    }
}

/// Checks the rules before they are saved; empty when they are valid, else what is wrong with the
/// first faulty rule.
pub fn validate_repo_rules(rules: &RepoRules) -> String {
    let searches: [(&str, Vec<&str>); 3] = [
        (
            "Naming rule",
            rules
                .naming_rules
                .iter()
                .map(|r| r.search.as_str())
                .collect(),
        ),
        (
            "Branch rule",
            rules
                .branch_rules
                .iter()
                .map(|r| r.search.as_str())
                .collect(),
        ),
        (
            "Tag rule",
            rules.tag_rules.iter().map(|r| r.search.as_str()).collect(),
        ),
    ];
    for (label, list) in searches {
        for (index, search) in list.iter().enumerate() {
            if search.trim().is_empty() {
                return format!("{label} {}: the search query is empty.", index + 1);
            }
            if let Err(error) = compile_insensitive(search) {
                return format!("{label} {}: {error}", index + 1);
            }
        }
    }
    for (label, list) in [
        ("Naming rule", &rules.naming_rules),
        ("Branch rule", &rules.branch_rules),
    ] {
        for (index, rule) in list.iter().enumerate() {
            if rule.kind == "image" && rule.value.trim().is_empty() {
                return format!("{label} {}: choose an image.", index + 1);
            }
            if rule.kind == "remote-image" && !is_remote_image_url(&rule.value) {
                return format!("{label} {}: give the image’s https:// address.", index + 1);
            }
        }
    }
    for (index, rule) in rules.tag_rules.iter().enumerate() {
        if rule.tags.is_empty() {
            return format!("Tag rule {}: give at least one tag.", index + 1);
        }
    }
    String::new()
}

fn capitalized(word: &str) -> String {
    let mut chars = word.chars();
    chars.next().map_or(String::new(), |first| {
        first.to_uppercase().chain(chars).collect()
    })
}

/// The image marker's index when a word is one.
fn image_index(word: &str) -> Option<usize> {
    word.strip_prefix(IMAGE_START)?
        .strip_suffix(IMAGE_END)?
        .parse()
        .ok()
}

/// Builds a clean name from a folder name (or a branch name, with the branch rules): applies the
/// naming rules in order, then separates the words at dashes, underscores and spaces and
/// capitalizes each (with `words` false, only spaces separate and nothing is capitalized). An
/// invalid rule is skipped. The images have no `src` yet.
pub fn apply_naming_rules(folder_name: &str, rules: &[NamingRule], words: bool) -> Vec<NamePart> {
    let mut images: Vec<&NamingRule> = Vec::new();
    let mut name = folder_name.to_string();
    for rule in rules {
        let Some(pattern) = compile_rule(&rule.search) else {
            continue;
        };
        if rule.kind != "text" {
            if !is_match(&pattern, &name) {
                continue;
            }
            // Spaces around the marker keep the image apart from its neighbours' words.
            let marker = format!(" {IMAGE_START}{}{IMAGE_END} ", images.len());
            images.push(rule);
            name = replace_first_with(&pattern, &name, &marker);
        } else {
            name = replace_first(&pattern, &name, &rule.value);
        }
    }
    let separator = |c: char| c.is_whitespace() || (words && (c == '-' || c == '_'));
    let mut parts = Vec::new();
    let mut pending: Vec<String> = Vec::new();
    let flush = |pending: &mut Vec<String>, parts: &mut Vec<NamePart>| {
        if !pending.is_empty() {
            parts.push(NamePart::Text {
                text: pending.join(" "),
            });
        }
        pending.clear();
    };
    for word in name.split(separator).filter(|w| !w.is_empty()) {
        if let Some(rule) = image_index(word).and_then(|i| images.get(i)) {
            flush(&mut pending, &mut parts);
            parts.push(NamePart::Image {
                path: rule.value.clone(),
                remote: (rule.kind == "remote-image").then_some(true),
                src: None,
            });
        } else {
            pending.push(if words {
                capitalized(word)
            } else {
                word.to_string()
            });
        }
    }
    flush(&mut pending, &mut parts);
    parts
}

/// Writes a clean name as plain text: its texts, the images left out.
pub fn clean_text_of(parts: &[NamePart]) -> String {
    parts
        .iter()
        .filter_map(|part| match part {
            NamePart::Text { text } => Some(text.as_str()),
            NamePart::Image { .. } => None,
        })
        .collect::<Vec<_>>()
        .join(" ")
}

/// What a tag rule is tested on.
pub struct TagSubject<'a> {
    pub folder_name: &'a str,
    pub real_name: &'a str,
    pub path: &'a str,
    pub org: Option<&'a str>,
    pub branch: Option<&'a str>,
}

fn tag_target_of<'a>(subject: &TagSubject<'a>, target: &str) -> &'a str {
    match target {
        "org-name" => subject.real_name,
        "org" => subject.org.unwrap_or(""),
        "path" => subject.path,
        "branch" => subject.branch.unwrap_or(""),
        _ => subject.folder_name,
    }
}

/// Gives the tags of a repository: those of every rule whose query matches the rule's target,
/// without duplicates, in the order of the rules.
pub fn tags_of(subject: &TagSubject, rules: &[TagRule]) -> Vec<String> {
    let mut tags: Vec<String> = Vec::new();
    for rule in rules {
        let Some(pattern) = compile_rule(&rule.search) else {
            continue;
        };
        if is_match(&pattern, tag_target_of(subject, &rule.target)) {
            for tag in &rule.tags {
                if !tags.contains(tag) {
                    tags.push(tag.clone());
                }
            }
        }
    }
    tags
}

/// Reads and writes `repo-rules.json`.
#[derive(Clone)]
pub struct RulesStore {
    location: ConfigLocation,
}

impl RulesStore {
    pub fn new(location: ConfigLocation) -> Self {
        Self { location }
    }

    /// The saved rules; none before the first save.
    pub fn read(&self) -> RepoRules {
        parse_repo_rules(&read_json(&self.location.file("repo-rules.json")).unwrap_or(Value::Null))
    }

    /// Saves rules (untrusted), refusing invalid ones.
    pub fn write(&self, value: &Value) -> Result<(), String> {
        let rules = parse_repo_rules(value);
        let problem = validate_repo_rules(&rules);
        if !problem.is_empty() {
            return Err(problem);
        }
        write_typed(&self.location.file("repo-rules.json"), &rules, 0o644)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn text_rule(search: &str, value: &str) -> NamingRule {
        NamingRule {
            search: search.into(),
            kind: "text".into(),
            value: value.into(),
        }
    }

    fn texts(parts: &[NamePart]) -> Vec<String> {
        parts
            .iter()
            .map(|p| match p {
                NamePart::Text { text } => text.clone(),
                NamePart::Image { path, .. } => format!("<{path}>"),
            })
            .collect()
    }

    #[test]
    fn capitalizes_the_words_of_a_folder_name() {
        let parts = apply_naming_rules("shop-checkout_payment", &[], true);
        assert_eq!(texts(&parts), vec!["Shop Checkout Payment"]);
    }

    #[test]
    fn applies_the_rules_in_order() {
        let rules = [
            text_rule("checkout-payment", "Pay"),
            text_rule("^shop", "Mall"),
        ];
        let parts = apply_naming_rules("shop-checkout-payment-pay-landingpage", &rules, true);
        assert_eq!(clean_text_of(&parts), "Mall Pay Pay Landingpage");
    }

    #[test]
    fn a_rule_uses_the_groups_of_its_expression() {
        let parts = apply_naming_rules("web-shop", &[text_rule("^(\\w+)-(\\w+)$", "$2 $1")], true);
        assert_eq!(clean_text_of(&parts), "Shop Web");
    }

    #[test]
    fn skips_an_empty_or_invalid_rule() {
        let rules = [text_rule("", "x"), text_rule("(", "x")];
        assert_eq!(
            clean_text_of(&apply_naming_rules("a-b", &rules, true)),
            "A B"
        );
    }

    #[test]
    fn an_image_rule_splits_the_name() {
        let rule = NamingRule {
            search: "mfe".into(),
            kind: "image".into(),
            value: "/i.png".into(),
        };
        let parts = apply_naming_rules("shop-mfe-web", &[rule], true);
        assert_eq!(texts(&parts), vec!["Shop", "</i.png>", "Web"]);
        assert_eq!(clean_text_of(&parts), "Shop Web");
        let remote = NamingRule {
            search: "mfe".into(),
            kind: "remote-image".into(),
            value: "https://x/i.png".into(),
        };
        let parts = apply_naming_rules("mfe", &[remote], true);
        assert_eq!(
            serde_json::to_value(&parts).unwrap(),
            json!([{"type": "image", "path": "https://x/i.png", "remote": true, "src": null}])
        );
    }

    #[test]
    fn a_branch_name_keeps_its_text() {
        let rules = [text_rule("^feature/", "")];
        let parts = apply_naming_rules("feature/Add-Thing", &rules, false);
        assert_eq!(texts(&parts), vec!["Add-Thing"]);
    }

    #[test]
    fn gives_the_tags_of_the_matching_rules() {
        let subject = TagSubject {
            folder_name: "shop-web",
            real_name: "acme/shop-web",
            path: "/code/shop-web",
            org: Some("acme"),
            branch: Some("main"),
        };
        let rule = |search: &str, tags: &[&str], target: &str| TagRule {
            search: search.into(),
            tags: tags.iter().map(|t| t.to_string()).collect(),
            target: target.into(),
        };
        let rules = [
            rule("-web$", &["frontend", "web"], "name"),
            rule("^acme$", &["acme", "web"], "org"),
            rule("^main$", &["trunk"], "branch"),
            rule("^zzz", &["no"], "path"),
        ];
        assert_eq!(
            tags_of(&subject, &rules),
            vec!["frontend", "web", "acme", "trunk"]
        );
    }

    #[test]
    fn normalizes_what_the_page_sends() {
        let rules = parse_repo_rules(&json!({
            "namingRules": [{"search": "a", "value": "b", "type": "bogus"}, {"search": 1}, null],
            "branchRules": "no",
            "tagRules": [
                {"search": "x", "tags": [" a ", "a", "", 3, "b"], "includeOrg": true},
                {"search": "y", "tags": ["t"], "target": "path"},
                {"tags": ["lost"]}
            ],
            "tagColors": {"a": "#abcdef", "b": "red"}
        }));
        assert_eq!(rules.naming_rules, vec![text_rule("a", "b")]);
        assert!(rules.branch_rules.is_empty());
        assert_eq!(rules.tag_rules[0].tags, vec!["a", "b"]);
        assert_eq!(rules.tag_rules[0].target, "org-name");
        assert_eq!(rules.tag_rules[1].target, "path");
        assert_eq!(rules.tag_rules.len(), 2);
        assert_eq!(rules.tag_styles["a"], json!({"background": "#ABCDEF"}));
        assert!(!rules.tag_styles.contains_key("b"));
    }

    #[test]
    fn normalizes_tag_styles() {
        let rules = parse_repo_rules(&json!({"tagStyles": {
            "a": {"background": "#abcdef", "text": "#12", "borderColor": "#000000", "borderWidth": 9},
            "b": {"borderWidth": 0},
            "c": {"borderWidth": 2.5}
        }}));
        assert_eq!(
            rules.tag_styles["a"],
            json!({"background": "#ABCDEF", "borderColor": "#000000", "borderWidth": 5})
        );
        assert_eq!(rules.tag_styles.len(), 1);
    }

    #[test]
    fn limits_the_length_of_a_field() {
        let long = "x".repeat(400);
        let rules = parse_repo_rules(&json!({"namingRules": [{"search": long, "value": long}]}));
        assert_eq!(rules.naming_rules[0].search.len(), 300);
    }

    #[test]
    fn the_store_saves_valid_rules_only() {
        let dir = tempfile::tempdir().unwrap();
        let store = RulesStore::new(ConfigLocation::new("/h", dir.path().to_path_buf()));
        assert_eq!(store.read(), RepoRules::default());
        let bad = json!({"tagRules": [{"search": "x", "tags": []}]});
        assert_eq!(
            store.write(&bad).unwrap_err(),
            "Tag rule 1: give at least one tag."
        );
        let good = json!({"namingRules": [{"search": "a", "value": "b"}]});
        store.write(&good).unwrap();
        assert_eq!(store.read().naming_rules.len(), 1);
    }

    #[test]
    fn validates_the_rules() {
        let mut rules = RepoRules::default();
        assert_eq!(validate_repo_rules(&rules), "");
        rules.naming_rules.push(text_rule(" ", "x"));
        assert_eq!(
            validate_repo_rules(&rules),
            "Naming rule 1: the search query is empty."
        );
        rules.naming_rules = vec![text_rule("(", "x")];
        assert!(validate_repo_rules(&rules).starts_with("Naming rule 1: "));
        rules.naming_rules = vec![NamingRule {
            search: "a".into(),
            kind: "image".into(),
            value: " ".into(),
        }];
        assert_eq!(
            validate_repo_rules(&rules),
            "Naming rule 1: choose an image."
        );
        rules.naming_rules = vec![NamingRule {
            search: "a".into(),
            kind: "remote-image".into(),
            value: "http://x/i.png".into(),
        }];
        assert_eq!(
            validate_repo_rules(&rules),
            "Naming rule 1: give the image’s https:// address."
        );
        rules.naming_rules.clear();
        rules.tag_rules.push(TagRule {
            search: "a".into(),
            tags: vec![],
            target: "name".into(),
        });
        assert_eq!(
            validate_repo_rules(&rules),
            "Tag rule 1: give at least one tag."
        );
    }
}
