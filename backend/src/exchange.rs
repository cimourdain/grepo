//! The export and import of the settings (local repositories paths, rules, View settings and,
//! when asked, custom themes): the file's format and its checks (a file is accepted whole or
//! refused), and the reading and writing of the stores.

use crate::config::{expand_path, is_absolute_path, SettingsStore};
use crate::presets::{parse_presets, PresetStore};
use crate::rules::{parse_repo_rules, validate_repo_rules, RepoRules, RulesStore, TagRule};
use crate::themes::{parse_custom_theme, CustomThemesStore};
use crate::views::{parse_repo_views, validate_repo_views, ViewsStore};
use chrono::{DateTime, Local, SecondsFormat, Utc};
use serde_json::{json, Map, Value};

pub const EXPORT_APP: &str = "grepo";
pub const EXPORT_FORMAT: u64 = 1;

/// What an export holds.
#[derive(Clone, Debug, PartialEq)]
pub struct ExchangeData {
    pub includes_local_paths: bool,
    pub local_repos_paths: Vec<String>,
    pub rules: RepoRules,
    pub views: Value,
    pub presets: Vec<Value>,
    pub custom_themes: Option<Vec<Value>>,
}

/// The name of an export file, from the time of the export (local time).
pub fn export_file_name(now: DateTime<Local>) -> String {
    format!("grepo-settings-{}.json", now.format("%Y%m%d-%H%M%S"))
}

/// Whether a tag rule depends on this computer's local paths.
pub fn is_local_path_rule(rule: &TagRule) -> bool {
    rule.target == "path"
}

fn without_local_paths(data: &ExchangeData) -> ExchangeData {
    let mut rules = data.rules.clone();
    rules.tag_rules.retain(|rule| !is_local_path_rule(rule));
    ExchangeData {
        includes_local_paths: false,
        local_repos_paths: vec![],
        rules,
        ..data.clone()
    }
}

/// Builds the file to write.
pub fn build_export_file(
    data: &ExchangeData,
    now: DateTime<Utc>,
    include_local_paths: bool,
) -> Value {
    let exported = if include_local_paths {
        ExchangeData {
            includes_local_paths: true,
            ..data.clone()
        }
    } else {
        without_local_paths(data)
    };
    let mut file = Map::new();
    file.insert("app".into(), json!(EXPORT_APP));
    file.insert("format".into(), json!(EXPORT_FORMAT));
    file.insert(
        "exportedAt".into(),
        json!(now.to_rfc3339_opts(SecondsFormat::Millis, true)),
    );
    file.insert(
        "includesLocalPaths".into(),
        json!(exported.includes_local_paths),
    );
    file.insert("localReposPaths".into(), json!(exported.local_repos_paths));
    file.insert(
        "rules".into(),
        serde_json::to_value(&exported.rules).unwrap_or(Value::Null),
    );
    file.insert(
        "view".into(),
        json!({ "views": exported.views, "presets": exported.presets }),
    );
    if let Some(themes) = &exported.custom_themes {
        file.insert("customThemes".into(), json!(themes));
    }
    Value::Object(file)
}

/// What the page shows of a file.
pub fn summarize(data: &ExchangeData) -> Value {
    json!({
        "includesLocalPaths": data.includes_local_paths,
        "localReposPaths": data.local_repos_paths.len(),
        "namingRules": data.rules.naming_rules.len(),
        "tagRules": data.rules.tag_rules.len(),
        "views": data.views["views"].as_array().map_or(0, Vec::len),
        "presets": data.presets.len(),
        "customThemes": data.custom_themes.as_ref().map_or(0, Vec::len),
    })
}

/// Checks a settings file (untrusted); `Err` is why it is refused.
pub fn parse_export_file(value: &Value, home: &str) -> Result<ExchangeData, String> {
    let not_grepo = || "This is not a Grepo settings file.".to_string();
    let raw = value.as_object().ok_or_else(not_grepo)?;
    if raw.get("app") != Some(&json!(EXPORT_APP)) {
        return Err(not_grepo());
    }
    if raw.get("format") != Some(&json!(EXPORT_FORMAT)) {
        let format = match raw.get("format") {
            None => "undefined".to_string(),
            Some(Value::String(text)) => text.clone(),
            Some(other) => other.to_string(),
        };
        return Err(format!(
            "This settings file’s format ({format}) is not supported."
        ));
    }

    // A file made without the local-path based settings says so; older files hold them.
    let includes_local_paths = raw.get("includesLocalPaths") != Some(&json!(false));
    let mut paths: Vec<String> = Vec::new();
    if includes_local_paths {
        let list = raw
            .get("localReposPaths")
            .and_then(Value::as_array)
            .ok_or("The local repositories paths are missing.")?;
        for path in list
            .iter()
            .filter_map(Value::as_str)
            .map(str::trim)
            .filter(|p| !p.is_empty())
        {
            if !paths.iter().any(|known| known == path) {
                paths.push(path.to_string());
            }
        }
        if paths.is_empty() {
            return Err("The file holds no local repositories path.".into());
        }
        if let Some(relative) = paths
            .iter()
            .find(|p| !is_absolute_path(&expand_path(p, home)))
        {
            return Err(format!("“{relative}” is not an absolute path."));
        }
    }

    if !raw.get("rules").is_some_and(Value::is_object) {
        return Err("The rules are missing.".into());
    }
    let mut rules = parse_repo_rules(&raw["rules"]);
    // Whatever such a file holds of the local-path based rules is left out, as it says.
    if !includes_local_paths {
        rules.tag_rules.retain(|rule| !is_local_path_rule(rule));
    }
    let problem = validate_repo_rules(&rules);
    if !problem.is_empty() {
        return Err(format!("The rules are invalid: {problem}"));
    }

    let view = raw
        .get("view")
        .filter(|v| v.is_object())
        .ok_or("The View settings are missing.")?;
    let views = parse_repo_views(&view["views"]);
    let problem = validate_repo_views(&views);
    if !problem.is_empty() {
        return Err(format!("The views are invalid: {problem}"));
    }
    let presets = parse_presets(&view["presets"]);

    let mut custom_themes = None;
    if let Some(themes) = raw.get("customThemes") {
        let list = themes.as_array().ok_or("The custom themes are invalid.")?;
        let mut parsed = Vec::new();
        for (index, theme) in list.iter().enumerate() {
            parsed.push(
                parse_custom_theme(theme)
                    .ok_or_else(|| format!("The custom theme number {} is invalid.", index + 1))?,
            );
        }
        custom_themes = Some(parsed);
    }
    Ok(ExchangeData {
        includes_local_paths,
        local_repos_paths: paths,
        rules,
        views,
        presets,
        custom_themes,
    })
}

/// Reads the stores into a file's data, and writes an imported file into them.
pub struct SettingsExchange {
    pub settings: SettingsStore,
    pub rules: RulesStore,
    pub views: ViewsStore,
    pub presets: PresetStore,
    pub themes: CustomThemesStore,
}

impl SettingsExchange {
    pub fn current(&self) -> ExchangeData {
        ExchangeData {
            includes_local_paths: true,
            local_repos_paths: self.settings.read().local_repos_paths,
            rules: self.rules.read(),
            views: self.views.read(),
            presets: self.presets.list(),
            custom_themes: None,
        }
    }

    pub fn export(
        &self,
        now: DateTime<Utc>,
        include_local_paths: bool,
        include_custom_themes: bool,
    ) -> Value {
        let mut data = self.current();
        if include_custom_themes {
            data.custom_themes = Some(self.themes.list());
        }
        build_export_file(&data, now, include_local_paths)
    }

    /// Replaces the current settings with a checked file's.
    pub fn apply(&self, data: &ExchangeData) -> Result<(), String> {
        let imported = if data.includes_local_paths {
            data.rules.clone()
        } else {
            let mut rules = data.rules.clone();
            rules.tag_rules.extend(
                self.rules
                    .read()
                    .tag_rules
                    .into_iter()
                    .filter(is_local_path_rule),
            );
            rules
        };
        self.rules
            .write(&serde_json::to_value(&imported).map_err(|e| e.to_string())?)?;
        self.views.write(&data.views)?;
        self.presets.replace_all(&data.presets)?;
        if data.includes_local_paths {
            self.settings
                .write(|s| s.local_repos_paths = data.local_repos_paths.clone())?;
        }
        if let Some(themes) = data.custom_themes.as_ref().filter(|t| !t.is_empty()) {
            self.themes.add_all(themes)?;
        }
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::config::ConfigLocation;
    use crate::json_file::write_json;
    use chrono::TimeZone;

    fn valid_file() -> Value {
        json!({
            "app": "grepo", "format": 1, "exportedAt": "2026-01-01T00:00:00.000Z",
            "includesLocalPaths": true,
            "localReposPaths": ["/code", " ~/work ", "/code"],
            "rules": {
                "namingRules": [{"search": "a", "type": "text", "value": "b"}],
                "tagRules": [
                    {"search": "x", "tags": ["t"], "target": "name"},
                    {"search": "/p", "tags": ["p"], "target": "path"}
                ]
            },
            "view": {
                "views": {"views": [{"id": "v", "name": "V", "fontSize": 16, "minItemWidth": 300}], "defaultId": "v"},
                "presets": [{"name": "P", "search": "s"}, {"name": "P", "search": "dup"}]
            }
        })
    }

    #[test]
    fn names_the_file_after_the_time() {
        let time = Local.with_ymd_and_hms(2026, 3, 4, 5, 6, 7).unwrap();
        assert_eq!(
            export_file_name(time),
            "grepo-settings-20260304-050607.json"
        );
    }

    #[test]
    fn accepts_a_valid_file() {
        let data = parse_export_file(&valid_file(), "/home/me").unwrap();
        assert_eq!(data.local_repos_paths, vec!["/code", "~/work"]);
        assert_eq!(data.rules.tag_rules.len(), 2);
        assert_eq!(data.presets.len(), 1);
        assert_eq!(data.custom_themes, None);
        let summary = summarize(&data);
        assert_eq!(summary["localReposPaths"], 2);
        assert_eq!(summary["views"], 1);
        assert_eq!(summary["presets"], 1);
        assert_eq!(summary["namingRules"], 1);
        assert_eq!(summary["customThemes"], 0);
    }

    #[test]
    fn refuses_what_is_not_a_settings_file() {
        let refused = |mutate: &dyn Fn(&mut Value)| {
            let mut file = valid_file();
            mutate(&mut file);
            parse_export_file(&file, "/h").unwrap_err()
        };
        assert_eq!(
            parse_export_file(&json!(1), "/h").unwrap_err(),
            "This is not a Grepo settings file."
        );
        assert_eq!(
            refused(&|f| f["app"] = json!("x")),
            "This is not a Grepo settings file."
        );
        assert_eq!(
            refused(&|f| f["format"] = json!(2)),
            "This settings file’s format (2) is not supported."
        );
        assert_eq!(
            refused(&|f| {
                f.as_object_mut().unwrap().remove("localReposPaths");
            }),
            "The local repositories paths are missing."
        );
        assert_eq!(
            refused(&|f| f["localReposPaths"] = json!([" "])),
            "The file holds no local repositories path."
        );
        assert_eq!(
            refused(&|f| f["localReposPaths"] = json!(["rel"])),
            "“rel” is not an absolute path."
        );
        assert_eq!(
            refused(&|f| f["rules"] = json!(null)),
            "The rules are missing."
        );
        assert!(
            refused(&|f| f["rules"]["namingRules"][0]["search"] = json!("("))
                .starts_with("The rules are invalid: Naming rule 1: ")
        );
        assert_eq!(
            refused(&|f| f["view"] = json!(null)),
            "The View settings are missing."
        );
        assert!(
            refused(&|f| f["view"]["views"] = json!({"views": [{"id": "a", "name": " "}]}))
                .starts_with("The views are invalid: ")
        );
        assert_eq!(
            refused(&|f| f["customThemes"] = json!("x")),
            "The custom themes are invalid."
        );
        assert_eq!(
            refused(&|f| f["customThemes"] = json!([{"name": ""}])),
            "The custom theme number 1 is invalid."
        );
    }

    #[test]
    fn a_file_without_local_paths_drops_the_path_rules() {
        let mut file = valid_file();
        file["includesLocalPaths"] = json!(false);
        file.as_object_mut().unwrap().remove("localReposPaths");
        let data = parse_export_file(&file, "/h").unwrap();
        assert!(data.local_repos_paths.is_empty());
        assert_eq!(data.rules.tag_rules.len(), 1);
    }

    #[test]
    fn builds_a_file_with_or_without_the_local_paths() {
        let data = parse_export_file(&valid_file(), "/h").unwrap();
        let time = Utc.with_ymd_and_hms(2026, 1, 2, 3, 4, 5).unwrap();
        let full = build_export_file(&data, time, true);
        assert_eq!(full["exportedAt"], "2026-01-02T03:04:05.000Z");
        assert_eq!(full["localReposPaths"].as_array().unwrap().len(), 2);
        let keys: Vec<&String> = full.as_object().unwrap().keys().collect();
        assert_eq!(keys[..3], ["app", "format", "exportedAt"]);
        let bare = build_export_file(&data, time, false);
        assert_eq!(bare["includesLocalPaths"], false);
        assert_eq!(bare["localReposPaths"], json!([]));
        assert_eq!(bare["rules"]["tagRules"].as_array().unwrap().len(), 1);
        assert_eq!(
            parse_export_file(&bare, "/h").map(|d| d.includes_local_paths),
            Ok(false)
        );
    }

    fn exchange(dir: &std::path::Path) -> SettingsExchange {
        let location = ConfigLocation::new("/home/me", dir.to_path_buf());
        SettingsExchange {
            settings: SettingsStore::new(location.clone(), "/home/me"),
            rules: RulesStore::new(location.clone()),
            views: ViewsStore::new(location.clone()),
            presets: PresetStore::new(location.clone()),
            themes: CustomThemesStore::new(location),
        }
    }

    #[test]
    fn exports_then_imports_into_the_stores() {
        let dir = tempfile::tempdir().unwrap();
        let exchange = exchange(dir.path());
        let data = parse_export_file(&valid_file(), "/home/me").unwrap();
        exchange.apply(&data).unwrap();
        assert_eq!(
            exchange.settings.read().local_repos_paths,
            vec!["/code", "~/work"]
        );
        assert_eq!(exchange.rules.read().tag_rules.len(), 2);
        assert_eq!(exchange.views.read()["defaultId"], "v");
        assert_eq!(exchange.presets.list().len(), 1);
        let file = exchange.export(Utc::now(), true, false);
        assert_eq!(
            parse_export_file(&file, "/home/me").unwrap(),
            exchange.current()
        );
    }

    #[test]
    fn an_import_without_local_paths_keeps_the_local_path_rules_and_the_paths() {
        let dir = tempfile::tempdir().unwrap();
        let exchange = exchange(dir.path());
        exchange
            .apply(&parse_export_file(&valid_file(), "/h").unwrap())
            .unwrap();
        let mut file = valid_file();
        file["includesLocalPaths"] = json!(false);
        file["rules"]["tagRules"] = json!([{"search": "n", "tags": ["new"], "target": "name"}]);
        exchange
            .apply(&parse_export_file(&file, "/h").unwrap())
            .unwrap();
        let targets: Vec<String> = exchange
            .rules
            .read()
            .tag_rules
            .iter()
            .map(|r| r.target.clone())
            .collect();
        assert_eq!(targets, vec!["name", "path"]);
        assert_eq!(
            exchange.settings.read().local_repos_paths,
            vec!["/code", "~/work"]
        );
    }

    #[test]
    fn imported_themes_are_added_with_a_free_name() {
        let dir = tempfile::tempdir().unwrap();
        let exchange = exchange(dir.path());
        let theme = json!({"name": "Mine", "colorScheme": "dark", "values": {}});
        let mut file = valid_file();
        file["customThemes"] = json!([theme]);
        let data = parse_export_file(&file, "/h").unwrap();
        exchange.apply(&data).unwrap();
        exchange.apply(&data).unwrap();
        let names: Vec<String> = exchange
            .themes
            .list()
            .iter()
            .map(|t| t["name"].as_str().unwrap().to_string())
            .collect();
        assert_eq!(names, vec!["Mine", "Mine (2)"]);
        write_json(&dir.path().join("x.json"), &json!({}), 0o644).unwrap();
        assert_eq!(
            exchange.export(Utc::now(), true, true)["customThemes"]
                .as_array()
                .unwrap()
                .len(),
            2
        );
    }
}
