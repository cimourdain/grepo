//! Grepo's Rust side: the window, the tray, the notifications, the stores of the configuration
//! folder and the commands the page calls (`window.api`, see `frontend/src/shared/ipc-contract.ts`).

mod actions;
mod child_env;
mod clone;
mod commands;
mod config;
mod desktop;
mod exchange;
mod git_auth;
mod git_profiles;
mod github_api;
mod github_data;
mod images;
mod inspect;
mod json_file;
mod jsre;
mod presets;
mod refresher;
mod repositories;
mod rules;
#[cfg(test)]
mod test_support;
mod themes;
mod tools;
mod updates;
mod views;

use commands::AppState;
use config::{ConfigLocation, SettingsStore};
use exchange::SettingsExchange;
use git_auth::{GitAuthStore, Keyring};
use git_profiles::{GitProfile, GitProfiles, ProfileServices};
use github_data::{
    GithubOrgsStore, GithubRepositoriesStore, PullRequestSettingsStore, PullRequestsStore,
};
use images::{http_fetcher, ImageLoader, RemoteImages};
use presets::PresetStore;
use refresher::{PullRequestsRefresher, RefresherDependencies};
use repositories::RepositoryStore;
use rules::RulesStore;
use std::sync::{Arc, Mutex};
#[cfg(target_os = "macos")]
use tauri::RunEvent;
use tauri::{Emitter, Manager};
use themes::CustomThemesStore;
use tools::ToolsStore;
use updates::AppUpdates;
use views::ViewsStore;

/// Builds what the commands use, and starts the background work.
fn build_state(app: &tauri::AppHandle) -> AppState {
    let home = dirs::home_dir().map_or_else(|| "/".to_string(), |p| config::path_text(&p));
    // The app's data folder is `grepo` in the system's configuration folder (`~/.config/grepo`).
    let data_dir = dirs::config_dir()
        .unwrap_or_else(|| std::path::PathBuf::from(&home).join(".config"))
        .join("grepo");
    let location = ConfigLocation::new(&home, data_dir.clone());
    let settings = SettingsStore::new(location.clone(), &home);
    let rules = RulesStore::new(location.clone());
    let views = ViewsStore::new(location.clone());
    let tools = ToolsStore::new(location.clone());
    let presets = PresetStore::new(location.clone());
    let themes = CustomThemesStore::new(location.clone());
    // What a git profile owns, built when it is first needed.
    let profile_location = location.clone();
    let notifier = app.clone();
    let factory: git_profiles::ServicesFactory = Arc::new(move |profile: &GitProfile| {
        let location = profile_location.with_prefix(&profile.file_prefix());
        let auth = GitAuthStore::new(
            location.clone(),
            Arc::new(Keyring::new(&profile.keyring_account())),
            profile.service,
            &profile.api_url(),
        );
        let pull_requests = PullRequestsStore::new(location.clone());
        let pull_request_settings = PullRequestSettingsStore::new(location.clone());
        let orgs = GithubOrgsStore::new(location.clone());
        let (search_auth, login_auth, owner_auth) = (auth.clone(), auth.clone(), auth.clone());
        let selection_orgs = orgs.clone();
        let notifier = notifier.clone();
        let github = profile.service == git_profiles::GitService::Github;
        let service = profile.service;
        let refresher = PullRequestsRefresher::new(RefresherDependencies {
            settings: pull_request_settings.clone(),
            store: pull_requests.clone(),
            search: Arc::new(move |query| {
                let auth = search_auth.clone();
                Box::pin(async move {
                    if !github {
                        return Err(format!(
                            "Fetching the pull requests of {} is not supported yet.",
                            service.label()
                        ));
                    }
                    let api = github_api::GithubApi::new(Arc::new(move || auth.token()));
                    api.search_pull_requests(&query)
                        .await
                        .map_err(|e| e.message)
                })
            }),
            is_logged_in: Arc::new(move || login_auth.state().logged_in),
            excluded_owner: Arc::new(move || {
                let login = owner_auth.state().login;
                (!selection_orgs.read().selection.include_personal && !login.is_empty())
                    .then_some(login)
            }),
            on_new_pull_requests: Arc::new(move |fresh| {
                commands::notify_new_pull_requests(&notifier, &fresh)
            }),
        });
        Arc::new(ProfileServices {
            profile: profile.clone(),
            auth,
            orgs,
            repositories: GithubRepositoriesStore::new(location),
            pull_requests,
            pull_request_settings,
            refresher,
        })
    });
    let profiles = GitProfiles::new(location.clone(), factory);

    let announcer = app.clone();
    let updates = AppUpdates::new(
        &app.package_info().version.to_string(),
        updates::can_install_update(
            option_env!("GREPO_BUILD"),
            cfg!(target_os = "linux"),
            std::env::var_os("APPIMAGE").is_some(),
        ),
        Arc::new(move |found| {
            let _ = announcer.emit("update:available-changed", found);
        }),
    );

    let images = Arc::new(ImageLoader::new(
        &home,
        Some(RemoteImages::new(
            data_dir.join("remote-images"),
            http_fetcher(),
        )),
    ));
    // The custom tools' icons: smaller, and kept in a folder of their own.
    let tool_icons = Arc::new(
        ImageLoader::new(
            &home,
            Some(
                RemoteImages::new(data_dir.join("remote-icons"), http_fetcher())
                    .with_max_height(images::TOOL_ICON_MAX_HEIGHT),
            ),
        )
        .with_max_height(images::TOOL_ICON_MAX_HEIGHT),
    );
    AppState {
        exchange: SettingsExchange {
            settings: settings.clone(),
            rules: rules.clone(),
            views: views.clone(),
            presets: presets.clone(),
            themes: themes.clone(),
        },
        repositories: RepositoryStore::new(location.clone()),
        home,
        location,
        settings,
        rules,
        views,
        tools,
        themes,
        presets,
        images,
        tool_icons,
        profiles,
        updates,
        run_git: commands::default_git(),
        pending_import: Mutex::new(None),
    }
}

/// Starts the app.
pub fn run() {
    // An app started from the macOS Finder doesn't see `code`: see `desktop::gui_path`.
    #[cfg(target_os = "macos")]
    std::env::set_var(
        "PATH",
        desktop::gui_path(true, &std::env::var("PATH").unwrap_or_default()),
    );

    let app = tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .setup(|app| {
            let state = build_state(app.handle());
            state.schedule_update_checks();
            for profile in state.profiles.all() {
                profile.refresher.reschedule();
            }
            let home = std::path::PathBuf::from(&state.home);
            app.manage(state);
            desktop::install_desktop_integration(&home);
            let tray = desktop::create_tray(app.handle())?;
            app.manage(tray);
            desktop::create_window(app.handle())?;
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::get_window_chrome,
            commands::apply_window_control,
            commands::open_external,
            commands::get_settings,
            commands::save_general_settings,
            commands::set_color_theme,
            commands::list_custom_themes,
            commands::create_custom_theme,
            commands::delete_custom_theme,
            commands::get_repositories,
            commands::refresh_repositories,
            commands::run_repository_action,
            commands::list_presets,
            commands::save_preset,
            commands::update_preset,
            commands::delete_preset,
            commands::configure_preset,
            commands::move_preset,
            commands::get_repo_rules,
            commands::save_repo_rules,
            commands::get_tools,
            commands::load_tool_icon,
            commands::save_tools,
            commands::get_repo_views,
            commands::save_repo_views,
            commands::pick_image,
            commands::load_image,
            commands::reload_image,
            commands::export_settings,
            commands::preview_import,
            commands::apply_import,
            commands::get_git_login,
            commands::login_to_git,
            commands::logout_from_git,
            commands::list_git_profiles,
            commands::add_git_profile,
            commands::delete_git_profile,
            commands::get_saved_pull_requests,
            commands::search_pull_requests,
            commands::get_pull_request_settings,
            commands::save_pull_request_settings,
            commands::refresh_pull_requests,
            commands::get_git_orgs,
            commands::inspect_git_orgs,
            commands::set_git_selection,
            commands::get_git_repositories,
            commands::inspect_git_repositories,
            commands::clone_git_repository,
            commands::check_for_update,
            commands::get_available_update,
            commands::get_update_changelog,
            commands::install_update,
        ])
        .build(tauri::generate_context!())
        .expect("error while building the app");

    app.run(|app, event| {
        // The macOS app stays alive, in the Dock, once its window is closed.
        #[cfg(target_os = "macos")]
        match event {
            RunEvent::ExitRequested {
                api, code: None, ..
            } => api.prevent_exit(),
            RunEvent::Reopen { .. } => desktop::show_window(app),
            _ => {}
        }
        #[cfg(not(target_os = "macos"))]
        let _ = (app, event);
    });
}
