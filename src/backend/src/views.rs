//! The views of Settings → Repos → Views (`repo-views.json`), and the checks of what the page
//! sends. Before the first save, the only view is the default one.

use crate::config::ConfigLocation;
use crate::json_file::{read_json, write_json};
use serde_json::{json, Map, Value};

const FONT_SIZE_RANGE: (f64, f64) = (8.0, 32.0);
const MIN_ITEM_WIDTH_RANGE: (f64, f64) = (160.0, 800.0);
const VIEW_NAME_MAX_LENGTH: usize = 40;
const DEFAULT_FONT_SIZE: f64 = 16.0;
const DEFAULT_MIN_ITEM_WIDTH: f64 = 300.0;
/// The attributes a card can show.
pub const VIEW_ATTRIBUTE_KEYS: [&str; 5] = ["org", "name", "branch", "tags", "buttons"];

fn default_view() -> Value {
    json!({
        "id": "default",
        "name": "Default",
        "fontSize": DEFAULT_FONT_SIZE as i64,
        "minItemWidth": DEFAULT_MIN_ITEM_WIDTH as i64
    })
}

/// Reads the attributes a view shows: tags and buttons by default, the others on request.
pub fn parse_view_attributes(value: &Value) -> Value {
    let mut attributes = Map::new();
    for key in VIEW_ATTRIBUTE_KEYS {
        let shown_by_default = key == "tags" || key == "buttons";
        let given = value.get(key);
        let shown = if shown_by_default {
            given != Some(&Value::Bool(false))
        } else {
            given == Some(&Value::Bool(true))
        };
        attributes.insert(key.into(), Value::Bool(shown));
    }
    Value::Object(attributes)
}

fn clamp(value: &Value, range: (f64, f64), fallback: f64) -> i64 {
    let number = value
        .as_f64()
        .filter(|n| n.is_finite())
        .map_or(fallback, f64::round);
    number.clamp(range.0, range.1) as i64
}

/// Normalizes views read from a file or sent by the page.
pub fn parse_repo_views(value: &Value) -> Value {
    let mut views: Vec<Value> = Vec::new();
    for item in value
        .get("views")
        .and_then(Value::as_array)
        .into_iter()
        .flatten()
    {
        let (Some(id), Some(name)) = (
            item.get("id").and_then(Value::as_str),
            item.get("name").and_then(Value::as_str),
        ) else {
            continue;
        };
        if id.is_empty() || views.iter().any(|view| view["id"] == id) {
            continue;
        }
        views.push(json!({
            "id": id,
            "name": name.trim().chars().take(VIEW_NAME_MAX_LENGTH).collect::<String>(),
            "fontSize": clamp(&item["fontSize"], FONT_SIZE_RANGE, DEFAULT_FONT_SIZE),
            "minItemWidth": clamp(&item["minItemWidth"], MIN_ITEM_WIDTH_RANGE, DEFAULT_MIN_ITEM_WIDTH),
        }));
    }
    if views.is_empty() {
        return json!({ "views": [default_view()], "defaultId": "default" });
    }
    let default_id = match value.get("defaultId").and_then(Value::as_str) {
        Some(id) if views.iter().any(|view| view["id"] == id) => id.to_string(),
        _ => views[0]["id"].as_str().unwrap_or("").to_string(),
    };
    json!({ "views": views, "defaultId": default_id })
}

/// Checks views before they are saved; empty when they are valid.
pub fn validate_repo_views(config: &Value) -> String {
    let views = config["views"].as_array().cloned().unwrap_or_default();
    if views.is_empty() {
        return "Keep at least one view.".into();
    }
    let mut names: Vec<String> = Vec::new();
    for view in &views {
        let name = view["name"].as_str().unwrap_or("");
        if name.trim().is_empty() {
            return "Every view needs a name.".into();
        }
        let key = name.trim().to_lowercase();
        if names.contains(&key) {
            return format!("Two views are named “{name}”.");
        }
        names.push(key);
    }
    if !views.iter().any(|view| view["id"] == config["defaultId"]) {
        return "Choose a default view.".into();
    }
    String::new()
}

/// Reads and writes `repo-views.json`.
#[derive(Clone)]
pub struct ViewsStore {
    location: ConfigLocation,
}

impl ViewsStore {
    pub fn new(location: ConfigLocation) -> Self {
        Self { location }
    }

    /// The saved views.
    pub fn read(&self) -> Value {
        parse_repo_views(&read_json(&self.location.file("repo-views.json")).unwrap_or(json!({})))
    }

    /// Saves views (untrusted), refusing invalid ones.
    pub fn write(&self, value: &Value) -> Result<(), String> {
        let views = parse_repo_views(value);
        let problem = validate_repo_views(&views);
        if !problem.is_empty() {
            return Err(problem);
        }
        write_json(&self.location.file("repo-views.json"), &views, 0o644)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn nothing_saved_is_the_default_view() {
        let dir = tempfile::tempdir().unwrap();
        let store = ViewsStore::new(ConfigLocation::new("/h", dir.path().to_path_buf()));
        let views = store.read();
        assert_eq!(views["defaultId"], "default");
        assert_eq!(views["views"][0]["fontSize"], 16);
        assert_eq!(views["views"][0]["minItemWidth"], 300);
    }

    #[test]
    fn clamps_and_drops_what_is_wrong() {
        let views = parse_repo_views(&json!({
            "views": [
                {"id": "a", "name": " A ", "fontSize": 100, "minItemWidth": "x"},
                {"id": "a", "name": "dup"},
                {"id": "", "name": "none"},
                {"id": "b", "name": "B", "fontSize": 1, "minItemWidth": 10}
            ],
            "defaultId": "zzz"
        }));
        assert_eq!(views["views"].as_array().unwrap().len(), 2);
        assert_eq!(views["views"][0]["name"], "A");
        assert_eq!(views["views"][0]["fontSize"], 32);
        assert_eq!(views["views"][0]["minItemWidth"], 300);
        assert_eq!(views["views"][1]["fontSize"], 8);
        assert_eq!(views["views"][1]["minItemWidth"], 160);
        assert_eq!(views["defaultId"], "a");
    }

    #[test]
    fn refuses_invalid_views() {
        let dir = tempfile::tempdir().unwrap();
        let store = ViewsStore::new(ConfigLocation::new("/h", dir.path().to_path_buf()));
        let two = json!({"views": [{"id": "a", "name": "X"}, {"id": "b", "name": " x "}]});
        assert_eq!(store.write(&two).unwrap_err(), "Two views are named “x”.");
        let blank = json!({"views": [{"id": "a", "name": " "}]});
        assert_eq!(store.write(&blank).unwrap_err(), "Every view needs a name.");
        store
            .write(&json!({"views": [{"id": "a", "name": "X"}], "defaultId": "a"}))
            .unwrap();
        assert_eq!(store.read()["views"][0]["name"], "X");
    }

    #[test]
    fn reads_the_attributes() {
        assert_eq!(
            parse_view_attributes(&json!({"org": true, "tags": false, "x": true})),
            json!({"org": true, "name": false, "branch": false, "tags": false, "buttons": true})
        );
        assert_eq!(
            parse_view_attributes(&json!(null)),
            json!({"org": false, "name": false, "branch": false, "tags": true, "buttons": true})
        );
    }
}
