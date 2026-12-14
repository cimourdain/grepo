//! The environment of the programs the app starts (the browser, VS Code, the custom tools).
//!
//! An AppImage starts the app through an `AppRun` script that points the process at the files it
//! bundles: `GIO_MODULE_DIR`, `GTK_PATH`, `GSETTINGS_SCHEMA_DIR`, `LD_LIBRARY_PATH`, the media
//! framework's `GST_*`, the bundled folders at the head of `XDG_DATA_DIRS`… A program the app
//! starts inherits them and loads the bundled libraries and modules instead of the system's, which
//! don't match: `xdg-open` then fails (exit status 4) and VS Code or a browser may not start. A
//! child gets the environment the app was started from instead: what mentions the AppImage's
//! folder is removed (a list of folders only loses its entries inside it).

use std::collections::BTreeMap;
use std::process::Command;

/// Variables the `AppRun` script sets to values that don't mention the AppImage's folder.
const APPRUN_VARIABLES: [&str; 4] = ["APPDIR", "APPIMAGE", "ARGV0", "GTK_THEME"];

/// What to change in the environment of a child: a variable to set, or (`None`) to remove.
pub type EnvChange = (String, Option<String>);

/// Works out what a child must not inherit from an AppImage.
///
/// * `vars` - the app's environment.
///
/// Returns the changes to make, none outside an AppImage (no `APPDIR`).
pub fn appimage_changes(vars: &BTreeMap<String, String>) -> Vec<EnvChange> {
    let Some(appdir) = vars.get("APPDIR").filter(|dir| !dir.is_empty()) else {
        return vec![];
    };
    let mut changes: Vec<EnvChange> = Vec::new();
    for (name, value) in vars {
        if APPRUN_VARIABLES.contains(&name.as_str()) {
            changes.push((name.clone(), None));
        } else if value.contains(appdir.as_str()) {
            let kept: Vec<&str> = value
                .split(':')
                .filter(|entry| !entry.is_empty() && !entry.contains(appdir.as_str()))
                .collect();
            changes.push((name.clone(), (!kept.is_empty()).then(|| kept.join(":"))));
        }
    }
    changes
}

/// Gives a command the environment the app was started from, not the AppImage's.
///
/// * `command` - the command to be started.
pub fn clean(command: &mut Command) {
    let vars: BTreeMap<String, String> = std::env::vars().collect();
    for (name, value) in appimage_changes(&vars) {
        match value {
            Some(value) => command.env(name, value),
            None => command.env_remove(name),
        };
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn env(pairs: &[(&str, &str)]) -> BTreeMap<String, String> {
        pairs
            .iter()
            .map(|(name, value)| (name.to_string(), value.to_string()))
            .collect()
    }

    #[test]
    fn changes_nothing_outside_an_appimage() {
        let vars = env(&[("PATH", "/usr/bin"), ("XDG_DATA_DIRS", "/usr/share")]);
        assert!(appimage_changes(&vars).is_empty());
    }

    #[test]
    fn removes_what_points_into_the_appimage() {
        let vars = env(&[
            ("APPDIR", "/tmp/.mount_Grepo1"),
            ("APPIMAGE", "/home/me/.local/bin/grepo"),
            ("GTK_THEME", "Adwaita:light"),
            ("GIO_MODULE_DIR", "/tmp/.mount_Grepo1/usr/lib/gio/modules"),
            (
                "XDG_DATA_DIRS",
                "/tmp/.mount_Grepo1/usr/share:/usr/share:/usr/local/share",
            ),
            ("LD_LIBRARY_PATH", "/tmp/.mount_Grepo1/usr/lib"),
            ("HOME", "/home/me"),
        ]);
        let changes: BTreeMap<String, Option<String>> =
            appimage_changes(&vars).into_iter().collect();
        assert_eq!(changes["APPDIR"], None);
        assert_eq!(changes["APPIMAGE"], None);
        assert_eq!(changes["GTK_THEME"], None);
        assert_eq!(changes["GIO_MODULE_DIR"], None);
        assert_eq!(changes["LD_LIBRARY_PATH"], None);
        assert_eq!(
            changes["XDG_DATA_DIRS"].as_deref(),
            Some("/usr/share:/usr/local/share")
        );
        assert!(!changes.contains_key("HOME"));
    }

    #[test]
    fn a_command_gets_the_changes() {
        let mut command = Command::new("true");
        command.env("KEPT", "1");
        clean(&mut command);
        // Outside an AppImage the test's own environment has no APPDIR: nothing is touched.
        let touched: Vec<_> = command
            .get_envs()
            .filter(|(name, _)| *name != "KEPT")
            .collect();
        assert_eq!(touched.len(), 0);
    }
}
