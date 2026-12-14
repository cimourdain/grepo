/**
 * The contract between the Rust app and the page: one command name per call, and the typed
 * `IpcApi` `window.api` offers (`renderer/src/api/tauri-api.ts` builds it on Tauri's `invoke`).
 * It is the single source of truth for both sides: a test checks that each command is registered
 * in `backend/src/lib.rs`.
 */
import type { AppSettingsView, ThemeSelection } from './app-settings'
import type { AvailableUpdate, ReleaseNotes, UpdateCheck } from './app-update'
import type {
  CloneResult,
  GithubOrgsResult,
  GithubRepositoriesResult,
  GithubSelection
} from './github-orgs'
import type {
  PullRequestRefreshStatus,
  PullRequestSettings,
  PullRequestSettingsView
} from './github-pull-request-settings'
import type { PullRequestSearchResult, SavedPullRequestsView } from './github-pull-requests'
import type { GitLoginResult, GitLoginState } from './git-auth'
import type { AddGitProfileResult, GitProfile, GitService } from './git-profiles'
import type { RepositoryActionChoice, RepositoryActionOutcome } from './repository-actions'
import type { PresetFilter, RepositoryPreset } from './repository-presets'
import type { ExchangeSummary } from './settings-exchange'
import type { RepoViews } from './repo-views'
import type { ToolsConfig } from './tools'
import type { RepoRules } from './repo-rules'
import type { RepositoryInventory } from './repository'
import type { ThemeDefinition } from './themes/theme-definition'

/** The commands of the Rust app (`backend/src/commands.rs`): one per call, named as it is. */
export const IpcChannel = {
  GetSettings: 'get_settings',
  SaveGeneralSettings: 'save_general_settings',
  SetColorTheme: 'set_color_theme',
  ListCustomThemes: 'list_custom_themes',
  CreateCustomTheme: 'create_custom_theme',
  DeleteCustomTheme: 'delete_custom_theme',
  GetRepositories: 'get_repositories',
  RefreshRepositories: 'refresh_repositories',
  RunRepositoryAction: 'run_repository_action',
  GetTools: 'get_tools',
  LoadToolIcon: 'load_tool_icon',
  SaveTools: 'save_tools',
  ListPresets: 'list_presets',
  SavePreset: 'save_preset',
  UpdatePreset: 'update_preset',
  DeletePreset: 'delete_preset',
  ConfigurePreset: 'configure_preset',
  MovePreset: 'move_preset',
  GetRepoRules: 'get_repo_rules',
  SaveRepoRules: 'save_repo_rules',
  GetRepoViews: 'get_repo_views',
  SaveRepoViews: 'save_repo_views',
  PickImage: 'pick_image',
  LoadImage: 'load_image',
  ReloadImage: 'reload_image',
  GetWindowChrome: 'get_window_chrome',
  ApplyWindowControl: 'apply_window_control',
  ExportSettings: 'export_settings',
  PreviewImport: 'preview_import',
  ApplyImport: 'apply_import',
  GetGitOrgs: 'get_git_orgs',
  InspectGitOrgs: 'inspect_git_orgs',
  SetGitSelection: 'set_git_selection',
  GetGitRepositories: 'get_git_repositories',
  InspectGitRepositories: 'inspect_git_repositories',
  CloneGitRepository: 'clone_git_repository',
  SearchPullRequests: 'search_pull_requests',
  GetSavedPullRequests: 'get_saved_pull_requests',
  GetPullRequestSettings: 'get_pull_request_settings',
  SavePullRequestSettings: 'save_pull_request_settings',
  RefreshPullRequests: 'refresh_pull_requests',
  ListGitProfiles: 'list_git_profiles',
  AddGitProfile: 'add_git_profile',
  DeleteGitProfile: 'delete_git_profile',
  GetGitLogin: 'get_git_login',
  LoginToGit: 'login_to_git',
  LogoutFromGit: 'logout_from_git',
  CheckForUpdate: 'check_for_update',
  GetAvailableUpdate: 'get_available_update',
  GetUpdateChangelog: 'get_update_changelog',
  InstallUpdate: 'install_update',
  /** Opens an `https:` link in the user's browser. */
  OpenExternal: 'open_external'
} as const

/** The events the Rust app pushes to the page. */
export const IpcEvent = {
  WindowMaximizedChanged: 'window:maximized-changed',
  /** The app asks the page to go to an address (a notification was clicked). */
  Navigate: 'app:navigate',
  /** The percentage of the update downloaded. */
  UpdateProgress: 'update:progress',
  /** The known newer release changed (`null`: none). */
  AvailableUpdateChanged: 'update:available-changed'
} as const

/** An action of the window's title bar. */
export type WindowControl = 'minimize' | 'toggle-maximize' | 'close' | 'start-drag'

/** What the title bar the app draws shows. */
export interface WindowChrome {
  /** Whether it draws the minimize, maximize and close buttons (macOS keeps its own). */
  drawsControls: boolean
  maximized: boolean
}

/** What an export includes. */
export interface ExportOptions {
  /**
   * Whether it includes the settings that depend on this computer's local paths: the local
   * repositories paths and the tag rules tested on the local path (default: yes).
   */
  includeLocalPaths: boolean
  /** Whether it includes the custom themes (default: no). */
  includeCustomThemes: boolean
}

/** The answer of an export or import step. */
export type ExchangeResult =
  /** The file was written, or the import applied. */
  | { status: 'done'; path: string; summary: ExchangeSummary }
  /** The import file was read and is valid; `applyImport` applies it. */
  | { status: 'ready'; path: string; summary: ExchangeSummary }
  | { status: 'cancelled' }
  | { status: 'error'; message: string }

/** What a call that can be refused answers. */
export type Outcome = { success: true } | { success: false; message: string }

/** The general settings the page saves. */
export interface GeneralSettingsRequest {
  /** The new local configuration folder; absent: unchanged. */
  configPath?: string
  /** The new local repositories paths; absent: unchanged. */
  localReposPaths?: string[]
  /** The new frequency of the release checks, `null` for never; absent: unchanged. */
  updateCheckHours?: number | null
}

/** What a preset's sidebar line can be changed to. */
export interface PresetConfiguration {
  sidebarEnabled?: boolean
  sidebarName?: string
}

/** The API of `window.api`. */
export interface IpcApi {
  getSettings: () => Promise<AppSettingsView>
  saveGeneralSettings: (request: GeneralSettingsRequest) => Promise<Outcome>
  setColorTheme: (theme: ThemeSelection) => Promise<Outcome>
  listCustomThemes: () => Promise<ThemeDefinition[]>
  /** Saves a new custom theme; refused when its name is used. */
  createCustomTheme: (theme: ThemeDefinition) => Promise<Outcome>
  /** Removes a custom theme; if it was selected, the default theme is selected. */
  deleteCustomTheme: (name: string) => Promise<Outcome>
  /** Reads the repositories saved by the last inspection. */
  getRepositories: () => Promise<RepositoryInventory>
  /** Inspects the local repositories folder and saves what it finds. */
  refreshRepositories: () => Promise<
    { success: true; inventory: RepositoryInventory } | { success: false; message: string }
  >
  /** Runs an action on repositories, given by their paths. */
  runRepositoryAction: (
    action: RepositoryActionChoice,
    paths: string[]
  ) => Promise<RepositoryActionOutcome[]>
  listPresets: () => Promise<RepositoryPreset[]>
  /** Saves a search and tag filter as a new preset (an existing name is overwritten). */
  savePreset: (name: string, filter: PresetFilter) => Promise<Outcome>
  /** Replaces the search and tag filter of an existing preset. */
  updatePreset: (name: string, filter: PresetFilter) => Promise<Outcome>
  deletePreset: (name: string) => Promise<Outcome>
  configurePreset: (name: string, change: PresetConfiguration) => Promise<Outcome>
  movePreset: (name: string, offset: -1 | 1) => Promise<Outcome>
  /** Reads the naming and tag rules of Settings → Repos. */
  getRepoRules: () => Promise<RepoRules>
  /** Saves the rules; the repositories then read with the new names and tags. */
  saveRepoRules: (rules: RepoRules) => Promise<Outcome>
  /** Reads the views of Settings → Repos → Views. */
  /** The tools of Settings → Tools. */
  getTools: () => Promise<ToolsConfig>
  saveTools: (tools: ToolsConfig) => Promise<Outcome>
  /** A custom tool's icon as a data URL, shrunk and kept (an `https:` address is downloaded once). */
  loadToolIcon: (icon: string) => Promise<string | null>
  getRepoViews: () => Promise<RepoViews>
  saveRepoViews: (views: RepoViews) => Promise<Outcome>
  /** Opens a file dialog to choose an image; `null` when cancelled. */
  pickImage: () => Promise<string | null>
  /**
   * Reads an image file, or with `remote` an `https:` address (downloaded once), as a data URL;
   * `null` when it can't be shown.
   */
  loadImage: (path: string, remote?: boolean) => Promise<string | null>
  /** Downloads an address's image again; `null` when it fails (the previous one is kept). */
  reloadImage: (url: string) => Promise<string | null>
  getWindowChrome: () => Promise<WindowChrome>
  applyWindowControl: (control: WindowControl) => Promise<void>
  /** Follows the app sending the page to an address; returns what stops following. */
  onNavigate: (listener: (path: string) => void) => () => void
  /** Follows the window being maximized or restored; returns what stops following. */
  onWindowMaximizedChanged: (listener: (maximized: boolean) => void) => () => void
  /** Asks where to save, then writes the settings file (local repositories paths, rules, View settings). */
  exportSettings: (options: ExportOptions) => Promise<ExchangeResult>
  /** Asks for a settings file and checks it; nothing is changed until `applyImport`. */
  previewImport: () => Promise<ExchangeResult>
  /** Applies the file `previewImport` checked, replacing the current settings. */
  applyImport: () => Promise<ExchangeResult>
  /** The git profiles (Settings → Git), each with its login state. */
  listGitProfiles: () => Promise<GitProfile[]>
  /** Adds a profile; `host` is empty for the service's own (github.com, gitlab.com, gitea.com). */
  addGitProfile: (service: GitService, name: string, host: string) => Promise<AddGitProfileResult>
  /** Deletes a profile, its token and what was fetched with it. */
  deleteGitProfile: (profile: string) => Promise<Outcome>
  /** The last inspection of the account's orgs and teams, and what is enabled; no network. */
  getGitOrgs: (profile: string) => Promise<GithubOrgsResult>
  /** Reads the account's orgs and teams from the service and saves them. */
  inspectGitOrgs: (profile: string) => Promise<GithubOrgsResult>
  setGitSelection: (profile: string, selection: GithubSelection) => Promise<Outcome>
  /** The saved result of the last repositories inspection, brought up to date with the local repositories; no network. */
  getGitRepositories: (profile: string) => Promise<GithubRepositoriesResult>
  /** Lists the repositories an enabled team is a code owner of, cloned or missing. */
  inspectGitRepositories: (profile: string) => Promise<GithubRepositoriesResult>
  /** Clones a repository into `targetPath` (empty: the local repositories path). */
  cloneGitRepository: (
    profile: string,
    org: string,
    name: string,
    targetPath: string
  ) => Promise<CloneResult>
  /** The pull request settings and the status of the last background fetch. */
  getPullRequestSettings: (profile: string) => Promise<PullRequestSettingsView>
  /** Saves the pull request settings; the automatic refresh follows them. */
  savePullRequestSettings: (profile: string, settings: PullRequestSettings) => Promise<Outcome>
  /** Fetches the pull requests now with the saved query, and saves them. */
  refreshPullRequests: (profile: string) => Promise<PullRequestRefreshStatus>
  /** The pull requests the last background fetches saved, of a profile or (`null`) of all; no network. */
  getSavedPullRequests: (profile: string | null) => Promise<SavedPullRequestsView>
  /** Searches a GitHub profile's pull requests with a GitHub search query; nothing is saved. */
  searchPullRequests: (profile: string, query: string) => Promise<PullRequestSearchResult>
  getGitLogin: (profile: string) => Promise<GitLoginState>
  loginToGit: (profile: string, token: string) => Promise<GitLoginResult>
  logoutFromGit: (profile: string) => Promise<void>
  /** Asks GitHub whether a newer release exists. */
  checkForUpdate: () => Promise<UpdateCheck>
  /** The newer release the last check found, `null` when none; no network. */
  getAvailableUpdate: () => Promise<AvailableUpdate | null>
  /** The notes of the releases from this version to the newer one, most recent first. */
  getUpdateChangelog: () => Promise<ReleaseNotes[]>
  /** Follows the known newer release changing; returns what stops following. */
  onAvailableUpdateChanged: (listener: (update: AvailableUpdate | null) => void) => () => void
  /** Downloads the latest release and restarts into it; only answers when it could not. */
  installUpdate: () => Promise<Outcome>
  /** Follows the download of an update; returns what stops following. */
  onUpdateProgress: (listener: (percent: number) => void) => () => void
}
