//! The user's custom themes (`custom-themes.json`), and the checks of a theme sent by the page.
//! The included themes' names, the theme variables and the fallback values a custom theme takes
//! for a variable it doesn't give are read from `data/themes.json`, which a test keeps in step
//! with `frontend/src/shared/themes`.

use crate::config::ConfigLocation;
use crate::json_file::{read_json, write_json};
use fancy_regex::Regex;
use serde_json::{json, Map, Value};
use std::sync::LazyLock;

/// The longest a theme's name is.
pub const THEME_NAME_MAX_LENGTH: usize = 40;

struct ThemeData {
    ids: Vec<String>,
    names: Vec<String>,
    tokens: Vec<String>,
    light: Map<String, Value>,
    dark: Map<String, Value>,
}

static DATA: LazyLock<ThemeData> = LazyLock::new(|| {
    let raw: Value = serde_json::from_str(include_str!("../data/themes.json"))
        .expect("data/themes.json is valid");
    let strings = |key: &str| -> Vec<String> {
        raw[key]
            .as_array()
            .map(|list| {
                list.iter()
                    .filter_map(|v| v.as_str().map(str::to_string))
                    .collect()
            })
            .unwrap_or_default()
    };
    let object = |key: &str| {
        raw["fallbacks"][key]
            .as_object()
            .cloned()
            .unwrap_or_default()
    };
    ThemeData {
        ids: strings("ids"),
        names: strings("names"),
        tokens: strings("tokens"),
        light: object("light"),
        dark: object("dark"),
    }
});

/// Tells whether an id is an included theme's.
pub fn is_included_theme(id: &str) -> bool {
    DATA.ids.iter().any(|known| known == id)
}

static HEX_COLOR: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"(?i)^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$").unwrap());
static RGB_COLOR: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(
        r"(?i)^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*(?:,\s*(0|1|0?\.\d+|1\.0+)\s*)?\)$",
    )
    .unwrap()
});

/// Tells whether a value is a color a theme accepts: `#rgb`, `#rgba`, `#rrggbb`, `#rrggbbaa`,
/// `rgb()` or `rgba()`.
pub fn is_theme_color(value: &Value) -> bool {
    let Some(text) = value.as_str() else {
        return false;
    };
    if HEX_COLOR.is_match(text).unwrap_or(false) {
        return true;
    }
    match RGB_COLOR.captures(text) {
        Ok(Some(rgb)) => (1..=3).all(|i| {
            rgb.get(i)
                .and_then(|m| m.as_str().parse::<u32>().ok())
                .is_some_and(|c| c <= 255)
        }),
        _ => false,
    }
}

/// Checks a theme's name; empty when it is valid.
pub fn validate_theme_name(name: &str, taken: &[String]) -> String {
    if name.is_empty() {
        return "Give the theme a name.".into();
    }
    if name.encode_utf16().count() > THEME_NAME_MAX_LENGTH {
        return format!("A theme’s name has {THEME_NAME_MAX_LENGTH} characters at most.");
    }
    let lower = name.to_lowercase();
    if taken.iter().any(|other| other.to_lowercase() == lower) {
        format!("A theme named “{name}” already exists.")
    } else {
        String::new()
    }
}

/// Gives an imported theme a name no other has, with a number suffix.
pub fn unique_theme_name(name: &str, taken: &[String]) -> String {
    let used: Vec<String> = taken.iter().map(|other| other.to_lowercase()).collect();
    let mut candidate = name.to_string();
    let mut number = 2;
    while used.contains(&candidate.to_lowercase()) {
        let suffix = format!(" ({number})");
        let room = THEME_NAME_MAX_LENGTH.saturating_sub(suffix.chars().count());
        let head: String = name.chars().take(room).collect();
        candidate = format!("{}{suffix}", head.trim_end());
        number += 1;
    }
    candidate
}

/// Reads a custom theme (untrusted): a name, a color scheme and a color for every variable,
/// the ones not given taking the Light or Catppuccin Mocha theme's.
pub fn parse_custom_theme(value: &Value) -> Option<Value> {
    let raw = value.as_object()?;
    let name = raw
        .get("name")
        .and_then(Value::as_str)
        .unwrap_or("")
        .trim()
        .to_string();
    if !validate_theme_name(&name, &[]).is_empty() {
        return None;
    }
    let scheme = raw.get("colorScheme").and_then(Value::as_str)?;
    let fallback = match scheme {
        "light" => &DATA.light,
        "dark" => &DATA.dark,
        _ => return None,
    };
    let given = raw.get("values")?.as_object()?;
    let mut values = Map::new();
    for token in &DATA.tokens {
        let color = given
            .get(token)
            .filter(|v| !v.is_null())
            .or_else(|| fallback.get(token))?;
        if !is_theme_color(color) {
            return None;
        }
        values.insert(token.clone(), color.clone());
    }
    Some(json!({ "name": name, "colorScheme": scheme, "values": values }))
}

fn name_of(theme: &Value) -> String {
    theme["name"].as_str().unwrap_or("").to_string()
}

/// Reads and writes `custom-themes.json`.
#[derive(Clone)]
pub struct CustomThemesStore {
    location: ConfigLocation,
}

impl CustomThemesStore {
    pub fn new(location: ConfigLocation) -> Self {
        Self { location }
    }

    /// The saved themes, in the order they were added; what isn't a theme is skipped.
    pub fn list(&self) -> Vec<Value> {
        match read_json(&self.location.file("custom-themes.json")) {
            Some(Value::Array(list)) => list.iter().filter_map(parse_custom_theme).collect(),
            _ => vec![],
        }
    }

    fn taken_names(themes: &[Value]) -> Vec<String> {
        DATA.names
            .iter()
            .cloned()
            .chain(themes.iter().map(name_of))
            .collect()
    }

    fn write(&self, themes: &[Value]) -> Result<(), String> {
        write_json(
            &self.location.file("custom-themes.json"),
            &Value::Array(themes.to_vec()),
            0o644,
        )
    }

    /// Adds a new theme (untrusted); an `Err` is the reason it was refused.
    pub fn create(&self, value: &Value) -> Result<(), String> {
        let theme = parse_custom_theme(value).ok_or("This theme isn’t valid.")?;
        let mut themes = self.list();
        let problem = validate_theme_name(&name_of(&theme), &Self::taken_names(&themes));
        if !problem.is_empty() {
            return Err(problem);
        }
        themes.push(theme);
        self.write(&themes)
    }

    /// Adds imported themes, none replacing another: a used name gets a number suffix.
    pub fn add_all(&self, imported: &[Value]) -> Result<(), String> {
        let mut themes = self.list();
        for theme in imported {
            let name = unique_theme_name(&name_of(theme), &Self::taken_names(&themes));
            let mut renamed = theme.clone();
            renamed["name"] = json!(name);
            themes.push(renamed);
        }
        self.write(&themes)
    }

    pub fn delete(&self, name: &str) -> Result<(), String> {
        let kept: Vec<Value> = self
            .list()
            .into_iter()
            .filter(|t| name_of(t) != name)
            .collect();
        self.write(&kept)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn theme(name: &str, scheme: &str) -> Value {
        json!({ "name": name, "colorScheme": scheme, "values": {} })
    }

    fn store() -> (tempfile::TempDir, CustomThemesStore) {
        let dir = tempfile::tempdir().unwrap();
        let location = ConfigLocation::new("/h", dir.path().to_path_buf());
        (dir, CustomThemesStore::new(location))
    }

    #[test]
    fn knows_the_included_themes() {
        assert!(is_included_theme("nord-frost"));
        assert!(!is_included_theme("sepia"));
        assert_eq!(DATA.ids.len(), DATA.names.len());
    }

    #[test]
    fn accepts_hex_and_rgb_colors_only() {
        for good in [
            "#fff",
            "#ffff",
            "#ffffff",
            "#FFFFFF80",
            "rgb(1, 2, 3)",
            "rgba(0,0,0,.5)",
        ] {
            assert!(is_theme_color(&json!(good)), "{good}");
        }
        for bad in [
            "#ff",
            "#fffff",
            "red",
            "rgb(256,0,0)",
            "rgba(0,0,0,2)",
            "url(x)",
        ] {
            assert!(!is_theme_color(&json!(bad)), "{bad}");
        }
        assert!(!is_theme_color(&json!(1)));
    }

    #[test]
    fn a_theme_takes_the_fallback_for_what_it_leaves_out() {
        let parsed = parse_custom_theme(&theme(" Mine ", "dark")).unwrap();
        assert_eq!(parsed["name"], "Mine");
        assert_eq!(
            parsed["values"].as_object().unwrap().len(),
            DATA.tokens.len()
        );
        assert_eq!(
            parsed["values"][&DATA.tokens[0]],
            DATA.dark[&DATA.tokens[0]]
        );
    }

    #[test]
    fn refuses_what_is_not_a_theme() {
        assert!(parse_custom_theme(&json!(null)).is_none());
        assert!(parse_custom_theme(&theme("", "dark")).is_none());
        assert!(parse_custom_theme(&theme("X", "sepia")).is_none());
        let mut bad = theme("X", "dark");
        bad["values"][&DATA.tokens[0]] = json!("nope");
        assert!(parse_custom_theme(&bad).is_none());
    }

    #[test]
    fn checks_names() {
        assert_eq!(validate_theme_name("", &[]), "Give the theme a name.");
        assert!(validate_theme_name(&"x".repeat(41), &[]).contains("40"));
        assert!(validate_theme_name("LIGHT", &["Light".into()]).contains("already exists"));
        assert_eq!(validate_theme_name("Mine", &["Light".into()]), "");
    }

    #[test]
    fn numbers_a_name_already_used() {
        let taken = vec!["Mine".to_string(), "mine (2)".to_string()];
        assert_eq!(unique_theme_name("Mine", &taken), "Mine (3)");
        assert_eq!(unique_theme_name("New", &taken), "New");
    }

    #[test]
    fn creates_lists_and_deletes() {
        let (_dir, store) = store();
        store.create(&theme("Mine", "light")).unwrap();
        assert_eq!(store.list().len(), 1);
        assert!(store.create(&theme("mine", "light")).is_err());
        assert!(store.create(&theme("light", "light")).is_err());
        store.delete("Mine").unwrap();
        assert!(store.list().is_empty());
    }

    #[test]
    fn imported_themes_get_a_free_name() {
        let (_dir, store) = store();
        store.create(&theme("Mine", "light")).unwrap();
        store
            .add_all(&[parse_custom_theme(&theme("Mine", "dark")).unwrap()])
            .unwrap();
        let names: Vec<String> = store.list().iter().map(name_of).collect();
        assert_eq!(names, vec!["Mine", "Mine (2)"]);
    }
}
