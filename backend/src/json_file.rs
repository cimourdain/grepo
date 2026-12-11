//! Reads and writes the JSON files of the local configuration folder.

use serde_json::Value;
use std::fs;
use std::io::Write;
use std::path::Path;

/// Reads a JSON file; `None` when it is missing, unreadable or invalid.
pub fn read_json(path: &Path) -> Option<Value> {
    serde_json::from_str(&fs::read_to_string(path).ok()?).ok()
}

/// Writes a JSON file whole and atomically (a temporary file renamed over it), creating its folder.
pub fn write_json(path: &Path, value: &Value, mode: u32) -> Result<(), String> {
    let parent = path.parent().ok_or("The file has no folder.")?;
    fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    let temporary = path.with_extension(format!("{}.tmp", std::process::id()));
    let mut text = serde_json::to_string_pretty(value).map_err(|e| e.to_string())?;
    text.push('\n');
    {
        let mut options = fs::OpenOptions::new();
        options.write(true).create(true).truncate(true);
        #[cfg(unix)]
        {
            use std::os::unix::fs::OpenOptionsExt;
            options.mode(mode);
        }
        #[cfg(not(unix))]
        let _ = mode;
        let mut file = options.open(&temporary).map_err(|e| e.to_string())?;
        file.write_all(text.as_bytes()).map_err(|e| e.to_string())?;
    }
    fs::rename(&temporary, path).map_err(|e| e.to_string())
}

/// Writes a value of the app's own types.
pub fn write_typed<T: serde::Serialize>(path: &Path, value: &T, mode: u32) -> Result<(), String> {
    write_json(
        path,
        &serde_json::to_value(value).map_err(|e| e.to_string())?,
        mode,
    )
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn writes_then_reads_and_creates_the_folder() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("a/b.json");
        write_json(&path, &json!({"x": 1}), 0o644).unwrap();
        assert_eq!(read_json(&path), Some(json!({"x": 1})));
        assert!(fs::read_to_string(&path).unwrap().ends_with("}\n"));
    }

    #[test]
    fn a_missing_or_invalid_file_reads_as_none() {
        let dir = tempfile::tempdir().unwrap();
        assert_eq!(read_json(&dir.path().join("none.json")), None);
        fs::write(dir.path().join("bad.json"), "{").unwrap();
        assert_eq!(read_json(&dir.path().join("bad.json")), None);
    }

    #[cfg(unix)]
    #[test]
    fn applies_the_mode() {
        use std::os::unix::fs::PermissionsExt;
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("secret.json");
        write_json(&path, &json!({}), 0o600).unwrap();
        assert_eq!(
            fs::metadata(&path).unwrap().permissions().mode() & 0o777,
            0o600
        );
    }
}
