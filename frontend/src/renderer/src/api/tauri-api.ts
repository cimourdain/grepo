/**
 * `window.api`: the typed calls the page makes to the Rust app (`frontend/src/shared/ipc-contract.ts`),
 * built on Tauri's `invoke` (one command per call, named in `IpcChannel`) and `listen` (the
 * events the app pushes). It also hands the `https:` links of the page to the user's browser:
 * the window itself never navigates away from the app, and the app opens only those.
 *
 * @example
 * installTauriApi() // before the app is mounted
 * await window.api.getSettings()
 */
import { invoke } from '@tauri-apps/api/core'
import { listen } from '@tauri-apps/api/event'

import { IpcChannel, IpcEvent, type IpcApi } from '../../../shared/ipc-contract'

/**
 * Follows an event of the app.
 *
 * @param event - the event's name.
 * @param listener - told of each payload.
 * @returns what stops following, even when called before the subscription is made.
 */
function follow<T>(event: string, listener: (payload: T) => void): () => void {
  let stop: (() => void) | null = null
  let stopped = false
  void listen<T>(event, (message) => listener(message.payload)).then((unlisten) => {
    if (stopped) unlisten()
    else stop = unlisten
  })
  return () => {
    stopped = true
    stop?.()
  }
}

/** The page's API, over Tauri. */
export function createTauriApi(): IpcApi {
  return {
    getSettings: () => invoke(IpcChannel.GetSettings),
    saveGeneralSettings: (request) => invoke(IpcChannel.SaveGeneralSettings, { request }),
    setColorTheme: (theme) => invoke(IpcChannel.SetColorTheme, { theme }),
    listCustomThemes: () => invoke(IpcChannel.ListCustomThemes),
    createCustomTheme: (theme) => invoke(IpcChannel.CreateCustomTheme, { theme }),
    deleteCustomTheme: (name) => invoke(IpcChannel.DeleteCustomTheme, { name }),
    getRepositories: () => invoke(IpcChannel.GetRepositories),
    refreshRepositories: () => invoke(IpcChannel.RefreshRepositories),
    runRepositoryAction: (action, paths) =>
      invoke(IpcChannel.RunRepositoryAction, { action, paths }),
    listPresets: () => invoke(IpcChannel.ListPresets),
    savePreset: (name, filter) => invoke(IpcChannel.SavePreset, { name, filter }),
    updatePreset: (name, filter) => invoke(IpcChannel.UpdatePreset, { name, filter }),
    deletePreset: (name) => invoke(IpcChannel.DeletePreset, { name }),
    configurePreset: (name, change) => invoke(IpcChannel.ConfigurePreset, { name, change }),
    movePreset: (name, offset) => invoke(IpcChannel.MovePreset, { name, offset }),
    getRepoRules: () => invoke(IpcChannel.GetRepoRules),
    saveRepoRules: (rules) => invoke(IpcChannel.SaveRepoRules, { rules }),
    getTools: () => invoke(IpcChannel.GetTools),
    loadToolIcon: (icon) => invoke(IpcChannel.LoadToolIcon, { icon }),
    saveTools: (tools) => invoke(IpcChannel.SaveTools, { tools }),
    getRepoViews: () => invoke(IpcChannel.GetRepoViews),
    saveRepoViews: (views) => invoke(IpcChannel.SaveRepoViews, { views }),
    pickImage: () => invoke(IpcChannel.PickImage),
    // An absent argument would be left out of the call: the app wants every one.
    loadImage: (path, remote) => invoke(IpcChannel.LoadImage, { path, remote: remote ?? null }),
    reloadImage: (url) => invoke(IpcChannel.ReloadImage, { url }),
    getWindowChrome: () => invoke(IpcChannel.GetWindowChrome),
    applyWindowControl: (control) => invoke(IpcChannel.ApplyWindowControl, { control }),
    onNavigate: (listener) => follow<string>(IpcEvent.Navigate, listener),
    onWindowMaximizedChanged: (listener) =>
      follow<boolean>(IpcEvent.WindowMaximizedChanged, listener),
    exportSettings: (options) => invoke(IpcChannel.ExportSettings, { options }),
    previewImport: () => invoke(IpcChannel.PreviewImport),
    applyImport: () => invoke(IpcChannel.ApplyImport),
    getGithubOrgs: () => invoke(IpcChannel.GetGithubOrgs),
    inspectGithubOrgs: () => invoke(IpcChannel.InspectGithubOrgs),
    setGithubSelection: (selection) => invoke(IpcChannel.SetGithubSelection, { selection }),
    getGithubRepositories: () => invoke(IpcChannel.GetGithubRepositories),
    inspectGithubRepositories: () => invoke(IpcChannel.InspectGithubRepositories),
    cloneGithubRepository: (org, name, targetPath) =>
      invoke(IpcChannel.CloneGithubRepository, { org, name, targetPath }),
    getPullRequestSettings: () => invoke(IpcChannel.GetPullRequestSettings),
    savePullRequestSettings: (settings) => invoke(IpcChannel.SavePullRequestSettings, { settings }),
    refreshPullRequests: () => invoke(IpcChannel.RefreshPullRequests),
    getSavedPullRequests: () => invoke(IpcChannel.GetSavedPullRequests),
    searchPullRequests: (query) => invoke(IpcChannel.SearchPullRequests, { query }),
    getGithubLogin: () => invoke(IpcChannel.GetGithubLogin),
    loginToGithub: (token) => invoke(IpcChannel.LoginToGithub, { token }),
    logoutFromGithub: () => invoke(IpcChannel.LogoutFromGithub),
    checkForUpdate: () => invoke(IpcChannel.CheckForUpdate),
    getAvailableUpdate: () => invoke(IpcChannel.GetAvailableUpdate),
    onAvailableUpdateChanged: (listener) =>
      follow<Parameters<typeof listener>[0]>(IpcEvent.AvailableUpdateChanged, listener),
    installUpdate: () => invoke(IpcChannel.InstallUpdate),
    onUpdateProgress: (listener) => follow<number>(IpcEvent.UpdateProgress, listener)
  }
}

/**
 * Hands the page's links to the browser: a click on a link to a web address doesn't navigate the
 * window, and the app opens it if it is `https:` (it checks).
 *
 * @param target - where clicks are listened to.
 * @returns what stops listening.
 */
export function openLinksInBrowser(target: Document = document): () => void {
  const onClick = (event: MouseEvent): void => {
    const link = (event.target as Element | null)?.closest?.('a[href]')
    const href = link?.getAttribute('href') ?? ''
    if (!/^[a-z][a-z0-9+.-]*:/i.test(href)) return
    event.preventDefault()
    void invoke(IpcChannel.OpenExternal, { url: href })
  }
  target.addEventListener('click', onClick)
  return () => target.removeEventListener('click', onClick)
}

/** Gives the page its API, when it runs in the desktop app (Tauri's own bridge is there). */
export function installTauriApi(): void {
  if (!('__TAURI_INTERNALS__' in window)) return
  ;(window as { api?: IpcApi }).api = createTauriApi()
  openLinksInBrowser()
}
