//! What tells the desktop about the app: which app is running (a release, a local build or a
//! development run), its name and icon, the window, the tray icon with its menu, the Linux
//! desktop entry (so docks and taskbars show the app's icon and name), and the notifications.

use crate::config::path_text;
use std::fs;
use std::path::Path;
use tauri::image::Image;
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIcon, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, Manager, WebviewUrl, WebviewWindow, WebviewWindowBuilder};

/// Which app is running: the app as released (built by the CI), a local build (`make build-*`)
/// or a development run (`make run-dev`). Their data folder is the same.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Flavor {
    Release,
    Local,
    Dev,
}

impl Flavor {
    /// The name to show.
    pub fn display_name(self) -> &'static str {
        match self {
            Flavor::Release => "Grepo",
            Flavor::Local => "Grepo - Local Build",
            Flavor::Dev => "Grepo - DEV",
        }
    }

    /// The window class, also the name of the Linux desktop entry and icon files.
    pub fn window_class(self) -> &'static str {
        match self {
            Flavor::Release => "grepo",
            Flavor::Local => "grepo-local",
            Flavor::Dev => "grepo-dev",
        }
    }

    /// The icon's PNG.
    pub fn icon_png(self) -> &'static [u8] {
        match self {
            Flavor::Release => include_bytes!("../../../resources/app-icon.png"),
            Flavor::Local => include_bytes!("../../../resources/app-icon-local.png"),
            Flavor::Dev => include_bytes!("../../../resources/app-icon-dev.png"),
        }
    }
}

/// This run's flavor.
pub fn flavor() -> Flavor {
    if cfg!(debug_assertions) {
        Flavor::Dev
    } else if option_env!("GREPO_BUILD") == Some("local") {
        Flavor::Local
    } else {
        Flavor::Release
    }
}

/// The background color of the native window: the default theme's, Catppuccin Mocha.
const BACKGROUND: tauri::window::Color = tauri::window::Color(0x1e, 0x1e, 0x2e, 0xff);
/// The window icon's size: a window given 256 pixels or more ends up with none on Linux.
const WINDOW_ICON_SIZE: u32 = 128;
/// The tray icon's size: systems scale it from there.
const TRAY_ICON_SIZE: u32 = 32;

/// The icon, resized to a square size.
pub fn icon_of_size(png: &[u8], size: u32) -> Option<Image<'static>> {
    let decoded = image::load_from_memory_with_format(png, image::ImageFormat::Png).ok()?;
    let resized = decoded
        .resize_exact(size, size, image::imageops::FilterType::Lanczos3)
        .to_rgba8();
    Some(Image::new_owned(resized.into_raw(), size, size))
}

/// Tells whether a page address belongs to the app: its own protocol, or in a development run the
/// dev server. The window itself never navigates anywhere else.
pub fn is_app_url(url: &url::Url) -> bool {
    url.scheme() == "tauri"
        || matches!(url.host_str(), Some("tauri.localhost" | "ipc.localhost"))
        || (cfg!(debug_assertions) && url.host_str() == Some("localhost"))
}

/// Tells whether a link may be opened in the user's browser: `https:` without credentials.
pub fn is_external_link_allowed(link: &str) -> bool {
    url::Url::parse(link).is_ok_and(|url| {
        url.scheme() == "https" && url.username().is_empty() && url.password().is_none()
    })
}

/// What the `PATH` an app started from the macOS Finder or Dock looks commands up in lacks: it
/// doesn't read the shell's profile, so VS Code's `code` (`/usr/local/bin`) or Homebrew's tools
/// wouldn't be found.
#[cfg_attr(not(target_os = "macos"), allow(dead_code))]
pub fn gui_path(is_mac: bool, path: &str) -> String {
    if !is_mac {
        return path.to_string();
    }
    let mut folders: Vec<&str> = path.split(':').filter(|f| !f.is_empty()).collect();
    for folder in ["/usr/local/bin", "/opt/homebrew/bin"] {
        if !folders.contains(&folder) {
            folders.push(folder);
        }
    }
    folders.join(":")
}

/// Creates the main window; the title bar is drawn by the app (`AppTitleBar.vue`), with its icon
/// and the window's buttons: desktops such as GNOME show no icon in theirs. macOS keeps its own.
pub fn create_window(app: &AppHandle) -> tauri::Result<WebviewWindow> {
    let flavor = flavor();
    let builder = WebviewWindowBuilder::new(app, "main", WebviewUrl::default())
        .title(flavor.display_name())
        .inner_size(1200.0, 800.0)
        .background_color(BACKGROUND)
        .on_navigation(is_app_url);
    #[cfg(target_os = "macos")]
    let builder = builder
        .title_bar_style(tauri::TitleBarStyle::Overlay)
        .hidden_title(true);
    #[cfg(not(target_os = "macos"))]
    let builder = builder.decorations(false);
    let window = builder.build()?;
    if let Some(icon) = icon_of_size(flavor.icon_png(), WINDOW_ICON_SIZE) {
        let _ = window.set_icon(icon);
    }
    // The title bar's maximize button follows the window, however it is maximized.
    let followed = window.clone();
    let last = std::sync::atomic::AtomicBool::new(false);
    window.on_window_event(move |event| {
        if matches!(event, tauri::WindowEvent::Resized(_)) {
            let maximized = followed.is_maximized().unwrap_or(false);
            if last.swap(maximized, std::sync::atomic::Ordering::SeqCst) != maximized {
                let _ = followed.emit("window:maximized-changed", maximized);
            }
        }
    });
    Ok(window)
}

/// Shows the main window: brings the open one forward, or creates it.
pub fn show_window(app: &AppHandle) {
    match app.get_webview_window("main") {
        Some(window) => {
            if window.is_minimized().unwrap_or(false) {
                let _ = window.unminimize();
            }
            let _ = window.show();
            let _ = window.set_focus();
        }
        None => {
            let _ = create_window(app);
        }
    }
}

/// Shows the window and sends its page to an address (a notification was clicked).
pub fn navigate_to(app: &AppHandle, path: &str) {
    show_window(app);
    let _ = app.emit_to("main", "app:navigate", path);
}

/// Adds the tray icon, with a menu (some Linux desktops only ever show the menu) and a click that
/// opens the window. The caller keeps it so it lives as long as the app.
pub fn create_tray(app: &AppHandle) -> tauri::Result<TrayIcon> {
    let flavor = flavor();
    let name = flavor.display_name();
    let open = MenuItem::with_id(app, "open", format!("Open {name}"), true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&open, &PredefinedMenuItem::separator(app)?, &quit])?;
    let mut builder = TrayIconBuilder::with_id("main")
        .tooltip(name)
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id().as_ref() {
            "open" => show_window(app),
            "quit" => app.exit(0),
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                show_window(tray.app_handle());
            }
        });
    if let Some(icon) = icon_of_size(flavor.icon_png(), TRAY_ICON_SIZE) {
        builder = builder.icon(icon);
    }
    builder.build(app)
}

/// Quotes an `Exec` argument, as the Desktop Entry specification asks.
fn quoted_exec_argument(argument: &str) -> String {
    if !argument.is_empty()
        && argument.chars().all(|c| {
            c.is_ascii_alphanumeric() || matches!(c, '_' | '.' | '/' | ':' | '=' | '+' | '-')
        })
    {
        return argument.to_string();
    }
    let escaped: String = argument
        .chars()
        .flat_map(|c| {
            if matches!(c, '\\' | '"' | '`' | '$') {
                vec!['\\', c]
            } else {
                vec![c]
            }
        })
        .collect();
    // The file's own format then reads a backslash as an escape: it has to be doubled.
    format!("\"{escaped}\"").replace('\\', "\\\\")
}

/// Writes a Linux `.desktop` file's text.
pub fn desktop_entry_text(
    command: &[String],
    icon_path: &str,
    listed: bool,
    flavor: Flavor,
) -> String {
    let exec = command
        .iter()
        .map(|a| quoted_exec_argument(a))
        .collect::<Vec<_>>()
        .join(" ");
    let mut lines = vec![
        "[Desktop Entry]".to_string(),
        "Type=Application".into(),
        format!("Name={}", flavor.display_name()),
        "Comment=Browse, filter and open the local repositories of a workspace".into(),
        format!("Exec={exec}"),
        format!("Icon={icon_path}"),
        "Terminal=false".into(),
        "Categories=Development;Utility;".into(),
        format!("StartupWMClass={}", flavor.window_class()),
    ];
    if !listed {
        lines.push("NoDisplay=true".into());
    }
    lines.push(String::new());
    lines.join("\n")
}

/// Writes the entry and its icon under the user's data folder. An unlisted run (from the
/// sources) leaves the entry of an installed app alone; returns whether it was written.
pub fn install_linux_desktop_entry(
    data_home: &Path,
    command: &[String],
    icon: &[u8],
    listed: bool,
    flavor: Flavor,
) -> std::io::Result<bool> {
    let id = flavor.window_class();
    let entry_path = data_home.join("applications").join(format!("{id}.desktop"));
    if !listed && fs::read_to_string(&entry_path).is_ok_and(|text| !text.contains("NoDisplay=true"))
    {
        return Ok(false);
    }
    let icon_folder = data_home
        .join("icons")
        .join("hicolor")
        .join("512x512")
        .join("apps");
    let icon_path = icon_folder.join(format!("{id}.png"));
    fs::create_dir_all(&icon_folder)?;
    fs::write(&icon_path, icon)?;
    fs::create_dir_all(data_home.join("applications"))?;
    fs::write(
        &entry_path,
        desktop_entry_text(command, &path_text(&icon_path), listed, flavor),
    )?;
    Ok(true)
}

/// Whether a system package installed the app: its desktop entry is among the system's data
/// folders, so the applications menu doesn't list it twice.
pub fn installed_by_system_package(data_dirs: &[String], flavor: Flavor) -> bool {
    data_dirs.iter().any(|dir| {
        Path::new(dir)
            .join("applications")
            .join(format!("{}.desktop", flavor.window_class()))
            .exists()
    })
}

/// Tells the Linux desktop about the app (nothing elsewhere, whose installers do it). Failing to
/// write the entry only costs a generic icon, so it is logged and goes no further.
pub fn install_desktop_integration(home: &Path) {
    if !cfg!(target_os = "linux") {
        return;
    }
    let flavor = flavor();
    let data_home = std::env::var_os("XDG_DATA_HOME")
        .map(std::path::PathBuf::from)
        .filter(|p| p.is_absolute())
        .unwrap_or_else(|| home.join(".local").join("share"));
    let app_image = std::env::var("APPIMAGE").ok().filter(|p| !p.is_empty());
    // A run from the sources (a development run) is hidden from the applications menu.
    let packaged = !cfg!(debug_assertions);
    let data_dirs: Vec<String> = std::env::var("XDG_DATA_DIRS")
        .unwrap_or_else(|_| "/usr/local/share:/usr/share".into())
        .split(':')
        .map(str::to_string)
        .collect();
    // A .deb or .rpm installs the entry itself: the AppImage alone writes its own.
    if packaged && app_image.is_none() && installed_by_system_package(&data_dirs, flavor) {
        return;
    }
    let Some(executable) =
        app_image.or_else(|| std::env::current_exe().ok().map(|p| path_text(&p)))
    else {
        return;
    };
    if let Err(error) = install_linux_desktop_entry(
        &data_home,
        &[executable],
        flavor.icon_png(),
        packaged,
        flavor,
    ) {
        eprintln!("Desktop entry not written: {error}");
    }
}

/// Shows a system notification of new pull requests; a click opens the Repos page on their
/// repositories (where the system reports the click: Linux).
pub fn notify(app: &AppHandle, title: &str, body: &str, route: String) {
    #[cfg(target_os = "linux")]
    {
        let app = app.clone();
        let (title, body) = (title.to_string(), body.to_string());
        std::thread::spawn(move || {
            let shown = notify_rust::Notification::new()
                .appname(flavor().display_name())
                .summary(&title)
                .body(&body)
                .icon(flavor().window_class())
                .action("default", "Open")
                .show();
            if let Ok(handle) = shown {
                handle.wait_for_action(|action| {
                    if action == "default" {
                        navigate_to(&app, &route);
                    }
                });
            }
        });
    }
    #[cfg(not(target_os = "linux"))]
    {
        use tauri_plugin_notification::NotificationExt;
        let _ = route;
        let _ = app.notification().builder().title(title).body(body).show();
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn each_flavor_has_its_name_class_and_icon() {
        assert_eq!(Flavor::Release.display_name(), "Grepo");
        assert_eq!(Flavor::Local.display_name(), "Grepo - Local Build");
        assert_eq!(Flavor::Dev.display_name(), "Grepo - DEV");
        assert_eq!(Flavor::Release.window_class(), "grepo");
        assert_eq!(Flavor::Local.window_class(), "grepo-local");
        assert_eq!(Flavor::Dev.window_class(), "grepo-dev");
        for flavor in [Flavor::Release, Flavor::Local, Flavor::Dev] {
            assert!(icon_of_size(flavor.icon_png(), 32).is_some());
        }
        assert_ne!(Flavor::Release.icon_png(), Flavor::Dev.icon_png());
    }

    #[test]
    fn a_test_run_is_a_development_run() {
        assert_eq!(flavor(), Flavor::Dev);
    }

    #[test]
    fn only_https_links_without_credentials_open_outside_the_app() {
        assert!(is_external_link_allowed(
            "https://github.com/example-org/example-repo"
        ));
        assert!(!is_external_link_allowed("http://github.com"));
        assert!(!is_external_link_allowed("file:///etc/passwd"));
        assert!(!is_external_link_allowed("https://user:pw@github.com"));
        assert!(!is_external_link_allowed("https://user@github.com"));
        assert!(!is_external_link_allowed("javascript:alert(1)"));
        assert!(!is_external_link_allowed("not a url"));
    }

    #[test]
    fn the_window_stays_on_the_app() {
        let url = |text: &str| url::Url::parse(text).unwrap();
        assert!(is_app_url(&url("tauri://localhost/index.html")));
        assert!(is_app_url(&url("http://tauri.localhost/")));
        assert!(!is_app_url(&url("https://github.com")));
        assert!(!is_app_url(&url("file:///etc/passwd")));
    }

    #[test]
    fn completes_the_path_on_macos_only() {
        assert_eq!(gui_path(false, "/usr/bin"), "/usr/bin");
        assert_eq!(
            gui_path(true, "/usr/bin:/usr/local/bin"),
            "/usr/bin:/usr/local/bin:/opt/homebrew/bin"
        );
        assert_eq!(gui_path(true, ""), "/usr/local/bin:/opt/homebrew/bin");
    }

    #[test]
    fn writes_a_desktop_entry() {
        let text = desktop_entry_text(
            &["/opt/Grepo.AppImage".into()],
            "/i/grepo.png",
            true,
            Flavor::Release,
        );
        assert!(text.contains("Exec=/opt/Grepo.AppImage\n"));
        assert!(text.contains("Name=Grepo\n"));
        assert!(text.contains("StartupWMClass=grepo\n"));
        assert!(!text.contains("NoDisplay"));
        let hidden = desktop_entry_text(&["/a b/x".into()], "/i.png", false, Flavor::Dev);
        assert!(hidden.contains("Exec=\"/a b/x\"\n"));
        assert!(hidden.contains("StartupWMClass=grepo-dev\n"));
        assert!(hidden.contains("NoDisplay=true\n"));
        assert_eq!(quoted_exec_argument("a\"b"), "\"a\\\\\"b\"");
    }

    #[test]
    fn installs_the_entry_and_its_icon_without_replacing_an_installed_app() {
        let dir = tempfile::tempdir().unwrap();
        let command = vec!["/usr/bin/grepo".to_string()];
        assert!(
            install_linux_desktop_entry(dir.path(), &command, b"png", true, Flavor::Release)
                .unwrap()
        );
        let entry = dir.path().join("applications/grepo.desktop");
        assert!(fs::read_to_string(&entry).unwrap().contains("Icon="));
        assert_eq!(
            fs::read(dir.path().join("icons/hicolor/512x512/apps/grepo.png")).unwrap(),
            b"png"
        );
        // An unlisted run leaves a listed entry alone.
        assert!(
            !install_linux_desktop_entry(dir.path(), &command, b"png", false, Flavor::Release)
                .unwrap()
        );
        // …but writes its own when there is none.
        assert!(
            install_linux_desktop_entry(dir.path(), &command, b"png", false, Flavor::Dev).unwrap()
        );
        assert!(
            fs::read_to_string(dir.path().join("applications/grepo-dev.desktop"))
                .unwrap()
                .contains("NoDisplay=true")
        );
    }

    #[test]
    fn finds_an_entry_a_system_package_installed() {
        let dir = tempfile::tempdir().unwrap();
        fs::create_dir_all(dir.path().join("applications")).unwrap();
        let dirs = vec![path_text(dir.path())];
        assert!(!installed_by_system_package(&dirs, Flavor::Release));
        fs::write(dir.path().join("applications/grepo.desktop"), "").unwrap();
        assert!(installed_by_system_package(&dirs, Flavor::Release));
        assert!(!installed_by_system_package(&dirs, Flavor::Local));
    }
}
