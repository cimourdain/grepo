//! The Repos presets (`presets.json`): saved page states, in the order the sidebar lists them.

use crate::config::ConfigLocation;
use crate::json_file::{read_json, write_json};
use crate::views::parse_view_attributes;
use serde_json::{json, Map, Value};

/// The longest a preset's name is.
pub const PRESET_NAME_MAX_LENGTH: usize = 60;
/// The longest the name of a preset's sidebar line is.
pub const PRESET_SIDEBAR_NAME_MAX_LENGTH: usize = 30;
const SORT_KEYS: [&str; 2] = ["name", "pullRequests"];

/// `lazy` or `regex` (presets saved before the modes).
pub fn parse_search_mode(value: &Value) -> &'static str {
    if value == "lazy" {
        "lazy"
    } else {
        "regex"
    }
}

/// Reads the criteria a list is sorted by; a list that isn't one is the default sort.
pub fn parse_sort(value: &Value) -> Value {
    let Some(list) = value.as_array() else {
        return json!([{ "key": "name", "direction": "asc" }]);
    };
    let mut sort: Vec<Value> = Vec::new();
    for item in list {
        let Some(key) = item.get("key").and_then(Value::as_str) else {
            continue;
        };
        if !SORT_KEYS.contains(&key) || sort.iter().any(|criterion| criterion["key"] == key) {
            continue;
        }
        let direction = if item["direction"] == "desc" {
            "desc"
        } else {
            "asc"
        };
        sort.push(json!({ "key": key, "direction": direction }));
    }
    Value::Array(sort)
}

fn parse_bound(value: &Value) -> Value {
    let number = match value {
        Value::Number(n) => n.as_f64(),
        Value::String(text) if !text.is_empty() => text.trim().parse::<f64>().ok(),
        _ => None,
    };
    match number {
        Some(n) if n.is_finite() && n >= 0.0 => json!(n.round() as u64),
        _ => Value::Null,
    }
}

/// Reads the range of pull request counts a filter keeps.
pub fn parse_pull_request_range(value: &Value) -> Value {
    json!({ "min": parse_bound(&value["min"]), "max": parse_bound(&value["max"]) })
}

/// Reads a tag or org filter: each entry `only` or `exclude`.
pub fn parse_tag_filter(value: &Value) -> Value {
    let mut filter = Map::new();
    for (tag, state) in value.as_object().into_iter().flatten() {
        if state == "only" || state == "exclude" {
            filter.insert(tag.clone(), state.clone());
        }
    }
    Value::Object(filter)
}

/// Normalizes what the page sends of its state (untrusted).
fn filter_fields(filter: &Value) -> Map<String, Value> {
    let search = match &filter["search"] {
        Value::Null => String::new(),
        Value::String(text) => text.clone(),
        other => other.to_string(),
    };
    let mut fields = Map::new();
    fields.insert("search".into(), json!(search));
    fields.insert(
        "searchMode".into(),
        json!(parse_search_mode(&filter["searchMode"])),
    );
    fields.insert("tagFilter".into(), parse_tag_filter(&filter["tagFilter"]));
    fields.insert("orgFilter".into(), parse_tag_filter(&filter["orgFilter"]));
    fields.insert(
        "viewId".into(),
        json!(filter["viewId"].as_str().unwrap_or("")),
    );
    fields.insert(
        "attributes".into(),
        parse_view_attributes(&filter["attributes"]),
    );
    fields.insert("sort".into(), parse_sort(&filter["sort"]));
    fields.insert(
        "pullRequestRange".into(),
        parse_pull_request_range(&filter["pullRequestRange"]),
    );
    fields
}

/// Reads a preset (untrusted); `None` when it isn't one.
pub fn parse_preset(value: &Value) -> Option<Value> {
    let raw = value.as_object()?;
    let name: String = raw
        .get("name")?
        .as_str()?
        .trim()
        .chars()
        .take(PRESET_NAME_MAX_LENGTH)
        .collect();
    raw.get("search")?.as_str()?;
    if name.is_empty() {
        return None;
    }
    let mut preset = Map::new();
    preset.insert("name".into(), json!(name));
    preset.extend(filter_fields(value));
    preset.insert("search".into(), raw["search"].clone());
    preset.insert(
        "sidebarEnabled".into(),
        json!(raw.get("sidebarEnabled") != Some(&json!(false))),
    );
    let sidebar_name: String = raw
        .get("sidebarName")
        .and_then(Value::as_str)
        .map(|n| {
            n.trim()
                .chars()
                .take(PRESET_SIDEBAR_NAME_MAX_LENGTH)
                .collect()
        })
        .unwrap_or_default();
    preset.insert("sidebarName".into(), json!(sidebar_name));
    Some(Value::Object(preset))
}

/// Parses a list of presets, keeping the first of each name.
pub fn parse_presets(value: &Value) -> Vec<Value> {
    let mut presets: Vec<Value> = Vec::new();
    for item in value.as_array().into_iter().flatten() {
        if let Some(preset) = parse_preset(item) {
            if !presets.iter().any(|other| other["name"] == preset["name"]) {
                presets.push(preset);
            }
        }
    }
    presets
}

fn missing(name: &str) -> String {
    format!("There is no preset “{name}”.")
}

/// Reads and writes `presets.json`.
#[derive(Clone)]
pub struct PresetStore {
    location: ConfigLocation,
}

impl PresetStore {
    pub fn new(location: ConfigLocation) -> Self {
        Self { location }
    }

    /// The presets, in order.
    pub fn list(&self) -> Vec<Value> {
        parse_presets(&read_json(&self.location.file("presets.json")).unwrap_or(json!([])))
    }

    /// Replaces every preset (an import).
    pub fn replace_all(&self, presets: &[Value]) -> Result<(), String> {
        write_json(
            &self.location.file("presets.json"),
            &Value::Array(presets.to_vec()),
            0o644,
        )
    }

    /// Saves a search as a preset; an existing name keeps its place and sidebar settings.
    pub fn save(&self, name: &Value, filter: &Value) -> Result<(), String> {
        let trimmed = name.as_str().map(str::trim).unwrap_or("");
        if trimmed.is_empty() {
            return Err("A preset needs a name.".into());
        }
        if trimmed.encode_utf16().count() > PRESET_NAME_MAX_LENGTH {
            return Err(format!(
                "A preset's name has at most {PRESET_NAME_MAX_LENGTH} characters."
            ));
        }
        let mut presets = self.list();
        let fields = filter_fields(filter);
        if let Some(existing) = presets.iter_mut().find(|preset| preset["name"] == trimmed) {
            existing.as_object_mut().unwrap().extend(fields);
        } else {
            let mut preset = Map::new();
            preset.insert("name".into(), json!(trimmed));
            preset.extend(fields);
            preset.insert("sidebarEnabled".into(), json!(true));
            preset.insert("sidebarName".into(), json!(""));
            presets.push(Value::Object(preset));
        }
        self.replace_all(&presets)
    }

    /// Replaces the search and filters of an existing preset.
    pub fn update(&self, name: &Value, filter: &Value) -> Result<(), String> {
        let mut presets = self.list();
        let preset = presets
            .iter_mut()
            .find(|preset| preset["name"] == *name)
            .ok_or_else(|| missing(name.as_str().unwrap_or("")))?;
        preset
            .as_object_mut()
            .unwrap()
            .extend(filter_fields(filter));
        self.replace_all(&presets)
    }

    pub fn delete(&self, name: &Value) -> Result<(), String> {
        let presets = self.list();
        if !presets.iter().any(|preset| preset["name"] == *name) {
            return Err(missing(name.as_str().unwrap_or("")));
        }
        let kept: Vec<Value> = presets
            .into_iter()
            .filter(|preset| preset["name"] != *name)
            .collect();
        self.replace_all(&kept)
    }

    /// Changes a preset's sidebar line.
    pub fn configure(&self, name: &Value, change: &Value) -> Result<(), String> {
        let mut presets = self.list();
        let preset = presets
            .iter_mut()
            .find(|preset| preset["name"] == *name)
            .ok_or_else(|| missing(name.as_str().unwrap_or("")))?;
        if let Some(enabled) = change.get("sidebarEnabled").and_then(Value::as_bool) {
            preset["sidebarEnabled"] = json!(enabled);
        }
        if let Some(text) = change.get("sidebarName").and_then(Value::as_str) {
            let short: String = text
                .trim()
                .chars()
                .take(PRESET_SIDEBAR_NAME_MAX_LENGTH)
                .collect();
            preset["sidebarName"] = json!(short);
        }
        self.replace_all(&presets)
    }

    /// Moves a preset one place up (`-1`) or down.
    pub fn move_by(&self, name: &Value, offset: i64) -> Result<(), String> {
        let mut presets = self.list();
        let index = presets
            .iter()
            .position(|preset| preset["name"] == *name)
            .ok_or_else(|| missing(name.as_str().unwrap_or("")))?;
        let target = if offset == -1 {
            index as i64 - 1
        } else {
            index as i64 + 1
        };
        if target < 0 || target >= presets.len() as i64 {
            return Ok(());
        }
        let moved = presets.remove(index);
        presets.insert(target as usize, moved);
        self.replace_all(&presets)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn store() -> (tempfile::TempDir, PresetStore) {
        let dir = tempfile::tempdir().unwrap();
        let store = PresetStore::new(ConfigLocation::new("/h", dir.path().to_path_buf()));
        (dir, store)
    }

    fn names(store: &PresetStore) -> Vec<String> {
        store
            .list()
            .iter()
            .map(|p| p["name"].as_str().unwrap().to_string())
            .collect()
    }

    #[test]
    fn saves_a_preset_with_normalized_fields() {
        let (_dir, store) = store();
        store
            .save(&json!(" Web "), &json!({"search": "-web$", "searchMode": "weird", "tagFilter": {"a": "only", "b": "?"}}))
            .unwrap();
        let preset = &store.list()[0];
        assert_eq!(preset["name"], "Web");
        assert_eq!(preset["search"], "-web$");
        assert_eq!(preset["searchMode"], "regex");
        assert_eq!(preset["tagFilter"], json!({"a": "only"}));
        assert_eq!(preset["sort"], json!([{"key": "name", "direction": "asc"}]));
        assert_eq!(preset["sidebarEnabled"], true);
        assert_eq!(
            preset["pullRequestRange"],
            json!({"min": null, "max": null})
        );
    }

    #[test]
    fn refuses_a_bad_name() {
        let (_dir, store) = store();
        assert_eq!(
            store.save(&json!("  "), &json!({})).unwrap_err(),
            "A preset needs a name."
        );
        assert!(store
            .save(&json!("x".repeat(61)), &json!({}))
            .unwrap_err()
            .contains("60"));
    }

    #[test]
    fn saving_an_existing_name_keeps_its_place_and_sidebar_settings() {
        let (_dir, store) = store();
        store.save(&json!("A"), &json!({"search": "1"})).unwrap();
        store.save(&json!("B"), &json!({"search": "2"})).unwrap();
        store
            .configure(
                &json!("A"),
                &json!({"sidebarName": " Alpha ", "sidebarEnabled": false}),
            )
            .unwrap();
        store.save(&json!("A"), &json!({"search": "3"})).unwrap();
        assert_eq!(names(&store), vec!["A", "B"]);
        assert_eq!(store.list()[0]["search"], "3");
        assert_eq!(store.list()[0]["sidebarName"], "Alpha");
        assert_eq!(store.list()[0]["sidebarEnabled"], false);
    }

    #[test]
    fn updates_deletes_and_moves() {
        let (_dir, store) = store();
        for name in ["A", "B", "C"] {
            store.save(&json!(name), &json!({"search": name})).unwrap();
        }
        store
            .update(&json!("B"), &json!({"search": "new"}))
            .unwrap();
        assert_eq!(store.list()[1]["search"], "new");
        store.move_by(&json!("C"), -1).unwrap();
        assert_eq!(names(&store), vec!["A", "C", "B"]);
        store.move_by(&json!("A"), -1).unwrap();
        store.move_by(&json!("B"), 1).unwrap();
        assert_eq!(names(&store), vec!["A", "C", "B"]);
        store.delete(&json!("C")).unwrap();
        assert_eq!(names(&store), vec!["A", "B"]);
        assert_eq!(
            store.delete(&json!("C")).unwrap_err(),
            "There is no preset “C”."
        );
        assert!(store.update(&json!("C"), &json!({})).is_err());
        assert!(store.move_by(&json!("C"), 1).is_err());
        assert!(store.configure(&json!("C"), &json!({})).is_err());
    }

    #[test]
    fn a_name_is_used_once() {
        let presets = parse_presets(&json!([
            {"name": "A", "search": "1"}, {"name": "A", "search": "2"}, {"name": "", "search": ""}, 3
        ]));
        assert_eq!(presets.len(), 1);
        assert_eq!(presets[0]["search"], "1");
    }

    #[test]
    fn reads_the_sort_and_the_range() {
        assert_eq!(
            parse_sort(
                &json!([{"key": "pullRequests", "direction": "desc"}, {"key": "name"}, {"key": "name"}, {"key": "x"}])
            ),
            json!([{"key": "pullRequests", "direction": "desc"}, {"key": "name", "direction": "asc"}])
        );
        assert_eq!(parse_sort(&json!([])), json!([]));
        assert_eq!(
            parse_pull_request_range(&json!({"min": "2", "max": -1})),
            json!({"min": 2, "max": null})
        );
    }
}
