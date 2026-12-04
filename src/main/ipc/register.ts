/**
 * Registers the main process's IPC handlers: one per channel of `src/shared/ipc-contract.ts`.
 * Everything the renderer sends is untrusted and checked here: an action only runs on
 * repositories the last inspection found, and a theme must be an included or saved custom one.
 *
 * @example
 * registerIpcHandlers(services)
 */
import { readFileSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { BrowserWindow, dialog, ipcMain } from 'electron'

import {
  customThemeNameOf,
  customThemeSelection,
  DEFAULT_COLOR_THEME,
  expandPath,
  isAbsolutePath,
  parseThemeSelection,
  validateUpdateCheckHours
} from '../../shared/app-settings'
import { enabledTeams } from '../../shared/github-orgs'
import { parseQuery, type FoundPullRequest } from '../../shared/github-pull-requests'
import { IpcChannel, IpcEvent, type GeneralSettingsRequest } from '../../shared/ipc-contract'
import { parseRepositoryAction } from '../../shared/repository-actions'
import type { PresetConfiguration } from '../../shared/ipc-contract'
import type { PresetFilter } from '../../shared/repository-presets'
import type { ActionEnvironment } from '../actions/run-repository-action'
import { runRepositoryAction } from '../actions/run-repository-action'
import type { ConfigLocation } from '../config/config-location'
import type { SettingsStore } from '../config/settings-store'
import { GithubApi, GithubApiError } from '../github/github-api'
import { applyWindowControl, windowChromeOf } from '../window/window-controls'
import type { SettingsExchange } from '../settings-exchange/settings-exchange'
import {
  exportFileName,
  parseExportFile,
  summarize,
  type ExchangeData
} from '../../shared/settings-exchange'
import type { GithubRepositoriesStore } from '../github/github-repositories-store'
import type { GithubOrgsStore } from '../github/github-orgs-store'
import { inspectAccount, inspectRepositories, markLocal } from '../github/inspect-github'
import { cloneRepository, type GitRunner } from '../repositories/clone-repository'
import type { GithubAuthStore } from '../github/github-auth-store'
import type { PresetStore } from '../presets/preset-store'
import { PullRequestsStore } from '../github/pull-requests-store'
import { PullRequestsRefresher } from '../github/pull-requests-refresher'
import type { PullRequestSettingsStore } from '../github/pull-request-settings-store'
import { decorateInventory, decoratePullRequests } from '../repositories/decorate-repositories'
import type { ImageLoader } from '../repositories/image-loader'
import type { RepositoryStore } from '../repositories/repository-store'
import type { RulesStore } from '../repositories/rules-store'
import type { ViewsStore } from '../repositories/views-store'
import type { CustomThemesStore } from '../themes/custom-themes-store'
import { scanRepositories } from '../repositories/scan-repositories'
import type { AppUpdates } from '../updates/app-updates'

/** What the handlers use. */
export interface Services {
  home: string
  location: ConfigLocation
  settings: SettingsStore
  repositories: RepositoryStore
  rules: RulesStore
  views: ViewsStore
  themes: CustomThemesStore
  images: ImageLoader
  presets: PresetStore
  github: GithubAuthStore
  githubOrgs: GithubOrgsStore
  exchange: SettingsExchange
  githubRepositories: GithubRepositoriesStore
  pullRequests: PullRequestsStore
  pullRequestSettings: PullRequestSettingsStore
  /** Told of the pull requests a background fetch found that the previous one didn't have. */
  onNewPullRequests: (pullRequests: FoundPullRequest[]) => void
  githubFetch: typeof fetch
  runGit: GitRunner
  actionEnvironment: ActionEnvironment
  updates: AppUpdates
}

/**
 * Registers the handlers.
 *
 * @param services - the stores and system pieces.
 */
export function registerIpcHandlers(services: Services): void {
  const { settings, repositories, presets, github, location, home, rules, images } = services
  /** The saved repositories with the clean names and tags the rules give. */
  const decorated = async (): Promise<ReturnType<RepositoryStore['read']>> => {
    const current = rules.read()
    await images.prefetch(current)
    return decorateInventory(
      repositories.read(),
      current,
      images,
      undefined,
      services.pullRequests.read().pullRequests
    )
  }

  ipcMain.handle(IpcChannel.GetWindowChrome, (event) =>
    windowChromeOf(
      process.platform,
      BrowserWindow.fromWebContents(event.sender)?.isMaximized() ?? false
    )
  )
  ipcMain.handle(IpcChannel.ApplyWindowControl, (event, control: unknown) => {
    const window = BrowserWindow.fromWebContents(event.sender)
    if (window) applyWindowControl(window, control)
  })

  /** Starts or restarts the background release checks from the saved frequency. */
  const scheduleUpdateChecks = (): void =>
    services.updates.schedule(settings.read().updateCheckHours)
  scheduleUpdateChecks()
  ipcMain.handle(IpcChannel.CheckForUpdate, () => services.updates.check())
  ipcMain.handle(IpcChannel.GetAvailableUpdate, () => services.updates.available())
  // No argument: the page only asks, what is installed is the latest release.
  ipcMain.handle(IpcChannel.InstallUpdate, (event) =>
    services.updates.install((percent) => {
      if (!event.sender.isDestroyed()) event.sender.send(IpcEvent.UpdateProgress, percent)
    })
  )

  ipcMain.handle(IpcChannel.GetSettings, () => settings.view())

  ipcMain.handle(IpcChannel.SaveGeneralSettings, (_event, request: GeneralSettingsRequest) => {
    try {
      const paths = request?.localReposPaths
      if (paths !== undefined) {
        if (!Array.isArray(paths) || paths.some((path) => typeof path !== 'string')) {
          throw new Error('The settings were not understood.')
        }
        const cleaned = [...new Set(paths.map((path) => path.trim()).filter((path) => path !== ''))]
        if (cleaned.length === 0) throw new Error('Give at least one local repositories path.')
        const relative = cleaned.find((path) => !isAbsolutePath(expandPath(path, home)))
        if (relative) throw new Error(`“${relative}” is not an absolute path.`)
        settings.write({ localReposPaths: cleaned })
      }
      const hours = request?.updateCheckHours
      if (hours !== undefined) {
        const problem = validateUpdateCheckHours(hours)
        if (problem !== '') throw new Error(`Not saved: ${problem}`)
        settings.write({ updateCheckHours: hours })
      }
      const configPath = request?.configPath
      if (configPath !== undefined) {
        if (typeof configPath !== 'string') throw new Error('The settings were not understood.')
        const typed = configPath.trim()
        // The settings above are copied with the other files if the folder changes.
        if (typed !== '' && expandPath(typed, home) !== location.current()) location.change(typed)
      }
      // Another configuration folder may hold another frequency.
      if (hours !== undefined || configPath !== undefined) scheduleUpdateChecks()
      return { success: true }
    } catch (error) {
      return { success: false, message: error instanceof Error ? error.message : String(error) }
    }
  })

  ipcMain.handle(IpcChannel.SetColorTheme, (_event, theme: unknown) => {
    const parsed = parseThemeSelection(theme)
    const custom = parsed && customThemeNameOf(parsed)
    if (!parsed || (custom !== null && !services.themes.list().some((t) => t.name === custom))) {
      return { success: false, message: 'This theme does not exist.' }
    }
    settings.write({ colorTheme: parsed })
    return { success: true }
  })

  ipcMain.handle(IpcChannel.ListCustomThemes, () => services.themes.list())
  ipcMain.handle(IpcChannel.CreateCustomTheme, (_event, theme: unknown) => {
    try {
      return services.themes.create(theme)
    } catch (error) {
      return { success: false, message: error instanceof Error ? error.message : String(error) }
    }
  })
  ipcMain.handle(IpcChannel.DeleteCustomTheme, (_event, name: unknown) => {
    try {
      if (typeof name !== 'string') throw new Error('This theme does not exist.')
      services.themes.delete(name)
      if (settings.read().colorTheme === customThemeSelection(name)) {
        settings.write({ colorTheme: DEFAULT_COLOR_THEME })
      }
      return { success: true }
    } catch (error) {
      return { success: false, message: error instanceof Error ? error.message : String(error) }
    }
  })

  ipcMain.handle(IpcChannel.GetRepositories, () => decorated())

  ipcMain.handle(IpcChannel.RefreshRepositories, async () => {
    try {
      const inventory = scanRepositories(settings.expandedLocalReposPaths())
      repositories.write(inventory)
      return { success: true, inventory: await decorated() }
    } catch (error) {
      return { success: false, message: error instanceof Error ? error.message : String(error) }
    }
  })

  ipcMain.handle(IpcChannel.RunRepositoryAction, (_event, action: unknown, paths: unknown) => {
    const choice = parseRepositoryAction(action)
    if (!choice || !Array.isArray(paths)) return []
    const wanted = new Set(paths.filter((path): path is string => typeof path === 'string'))
    const known = repositories
      .read()
      .repositories.filter((repository) => wanted.has(repository.path))
    return runRepositoryAction(choice, known, services.actionEnvironment)
  })

  ipcMain.handle(IpcChannel.ListPresets, () => presets.list())
  ipcMain.handle(IpcChannel.SavePreset, (_event, name: string, filter: PresetFilter) =>
    presets.save(name, filter)
  )
  ipcMain.handle(IpcChannel.UpdatePreset, (_event, name: string, filter: PresetFilter) =>
    presets.update(name, filter)
  )
  ipcMain.handle(IpcChannel.DeletePreset, (_event, name: string) => presets.delete(name))
  ipcMain.handle(IpcChannel.ConfigurePreset, (_event, name: string, change: PresetConfiguration) =>
    presets.configure(name, change)
  )
  ipcMain.handle(IpcChannel.MovePreset, (_event, name: string, offset: number) =>
    presets.move(name, offset === -1 ? -1 : 1)
  )

  ipcMain.handle(IpcChannel.GetRepoRules, () => rules.read())
  ipcMain.handle(IpcChannel.SaveRepoRules, (_event, value: unknown) => rules.write(value))
  ipcMain.handle(IpcChannel.GetRepoViews, () => services.views.read())
  ipcMain.handle(IpcChannel.SaveRepoViews, (_event, value: unknown) => services.views.write(value))
  ipcMain.handle(IpcChannel.PickImage, async (event) => {
    const window = BrowserWindow.fromWebContents(event.sender)
    const options = {
      title: 'Choose an image',
      properties: ['openFile' as const],
      filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg'] }]
    }
    const result = window
      ? await dialog.showOpenDialog(window, options)
      : await dialog.showOpenDialog(options)
    return result.canceled ? null : (result.filePaths[0] ?? null)
  })
  ipcMain.handle(IpcChannel.LoadImage, (_event, path: unknown, remote: unknown) => {
    if (typeof path !== 'string') return null
    return remote === true ? images.fetch(path) : images.load(path)
  })
  ipcMain.handle(IpcChannel.ReloadImage, (_event, url: unknown) =>
    typeof url === 'string' ? images.reload(url) : null
  )

  ipcMain.handle(IpcChannel.GetGithubLogin, () => github.state())
  ipcMain.handle(IpcChannel.LoginToGithub, async (_event, token: string) => {
    const result = await github.login(token)
    // With an automatic refresh set, the saved pull requests are brought up to date at once.
    if (result.success && services.pullRequestSettings.read().refreshMinutes !== null) {
      void refresher.refresh()
    }
    return result
  })
  ipcMain.handle(IpcChannel.LogoutFromGithub, () => {
    github.logout()
    services.githubOrgs.clear()
    services.githubRepositories.clear()
    services.pullRequests.clear()
  })

  const githubApi = (): GithubApi => new GithubApi(() => github.token(), services.githubFetch)
  /**
   * Turns a failed GitHub call into the answer the page shows.
   *
   * @param error - what was thrown.
   */
  const failure = (error: unknown): { success: false; message: string } => ({
    success: false,
    message:
      error instanceof GithubApiError || error instanceof Error ? error.message : String(error)
  })

  ipcMain.handle(IpcChannel.GetSavedPullRequests, async () => {
    const saved = services.pullRequests.read()
    return {
      ...saved,
      pullRequests: decoratePullRequests(
        saved.pullRequests,
        (await decorated()).repositories,
        rules.read(),
        images
      )
    }
  })

  ipcMain.handle(IpcChannel.SearchPullRequests, async (_event, query: unknown) => {
    const parsed = parseQuery(query)
    if (parsed === null) return failure(new Error('Type a search query (500 characters at most).'))
    if (!github.state().loggedIn) return failure(new Error('You are not logged in to GitHub.'))
    try {
      const { pullRequests, total } = await githubApi().searchPullRequests(parsed)
      return {
        success: true,
        total,
        pullRequests: decoratePullRequests(
          pullRequests,
          (await decorated()).repositories,
          rules.read(),
          images
        )
      }
    } catch (error) {
      return failure(error)
    }
  })

  // The saved pull requests the Repos page reads come from this background fetch, not from the
  // searches of the Pull Requests page.
  const refresher = new PullRequestsRefresher({
    settings: services.pullRequestSettings,
    store: services.pullRequests,
    search: (query) => githubApi().searchPullRequests(query),
    isLoggedIn: () => github.state().loggedIn,
    onNewPullRequests: services.onNewPullRequests
  })
  refresher.reschedule()
  ipcMain.handle(IpcChannel.GetPullRequestSettings, () => ({
    settings: services.pullRequestSettings.read(),
    status: refresher.status()
  }))
  ipcMain.handle(IpcChannel.SavePullRequestSettings, (_event, value: unknown) => {
    const outcome = services.pullRequestSettings.write(value)
    if (outcome.success) refresher.reschedule()
    return outcome
  })
  ipcMain.handle(IpcChannel.RefreshPullRequests, () => refresher.refresh())

  /** The checked import file waiting for `ApplyImport`. */
  let pendingImport: { path: string; data: ExchangeData } | null = null
  /** An import file is a few KB; this only refuses a wrong file. */
  const MAX_IMPORT_BYTES = 5_000_000

  ipcMain.handle(IpcChannel.ExportSettings, async (event, request: unknown) => {
    try {
      const window = BrowserWindow.fromWebContents(event.sender)
      // The time of the export is in the file's name; the same time is the file's `exportedAt`.
      const exportTime = new Date()
      const options = {
        title: 'Export the settings',
        defaultPath: join(home, exportFileName(exportTime)),
        filters: [{ name: 'JSON', extensions: ['json'] }]
      }
      const chosen = window
        ? await dialog.showSaveDialog(window, options)
        : await dialog.showSaveDialog(options)
      if (chosen.canceled || !chosen.filePath) return { status: 'cancelled' }
      // Local paths are included unless the page says `false`.
      const includeLocalPaths =
        (request as { includeLocalPaths?: unknown } | null)?.includeLocalPaths !== false
      // Custom themes are left out unless the page says `true`.
      const includeCustomThemes =
        (request as { includeCustomThemes?: unknown } | null)?.includeCustomThemes === true
      const file = services.exchange.export(exportTime, includeLocalPaths, includeCustomThemes)
      writeFileSync(chosen.filePath, `${JSON.stringify(file, null, 2)}\n`)
      return { status: 'done', path: chosen.filePath, summary: summarize(file) }
    } catch (error) {
      return { status: 'error', message: error instanceof Error ? error.message : String(error) }
    }
  })
  ipcMain.handle(IpcChannel.PreviewImport, async (event) => {
    pendingImport = null
    try {
      const window = BrowserWindow.fromWebContents(event.sender)
      const options = {
        title: 'Import settings',
        properties: ['openFile' as const],
        filters: [{ name: 'JSON', extensions: ['json'] }]
      }
      const chosen = window
        ? await dialog.showOpenDialog(window, options)
        : await dialog.showOpenDialog(options)
      const path = chosen.filePaths[0]
      if (chosen.canceled || !path) return { status: 'cancelled' }
      if (statSync(path).size > MAX_IMPORT_BYTES) {
        return { status: 'error', message: 'This file is too big to be a settings file.' }
      }
      let json: unknown
      try {
        json = JSON.parse(readFileSync(path, 'utf8'))
      } catch {
        return { status: 'error', message: 'This file is not valid JSON.' }
      }
      const parsed = parseExportFile(json, home)
      if (!parsed.success) return { status: 'error', message: parsed.message }
      pendingImport = { path, data: parsed.data }
      return { status: 'ready', path, summary: summarize(parsed.data) }
    } catch (error) {
      return { status: 'error', message: error instanceof Error ? error.message : String(error) }
    }
  })
  ipcMain.handle(IpcChannel.ApplyImport, () => {
    if (!pendingImport) return { status: 'error', message: 'Choose a settings file first.' }
    const { path, data } = pendingImport
    pendingImport = null
    try {
      services.exchange.apply(data)
      return { status: 'done', path, summary: summarize(data) }
    } catch (error) {
      return { status: 'error', message: error instanceof Error ? error.message : String(error) }
    }
  })

  ipcMain.handle(IpcChannel.GetGithubOrgs, () => ({
    success: true,
    view: services.githubOrgs.read()
  }))
  ipcMain.handle(IpcChannel.InspectGithubOrgs, async () => {
    try {
      const view = services.githubOrgs.saveInspection(await inspectAccount(githubApi()))
      return { success: true, view }
    } catch (error) {
      return failure(error)
    }
  })
  ipcMain.handle(IpcChannel.SetGithubSelection, (_event, selection: unknown) => {
    services.githubOrgs.saveSelection(selection)
    return { success: true }
  })
  ipcMain.handle(IpcChannel.GetGithubRepositories, () => {
    const saved = services.githubRepositories.read()
    return {
      success: true,
      // The local repositories may have changed since the inspection.
      repositories: markLocal(saved.repositories, repositories.read().repositories),
      inspectedAt: saved.inspectedAt
    }
  })
  ipcMain.handle(IpcChannel.InspectGithubRepositories, async () => {
    try {
      const view = services.githubOrgs.read()
      if (!view.inspection) return failure(new Error('Inspect the organizations and teams first.'))
      const teams = enabledTeams(view.inspection, view.selection)
      if (teams.length === 0) return failure(new Error('No team is enabled.'))
      // The local repositories are read again, so a repository cloned meanwhile shows as cloned.
      try {
        repositories.write(scanRepositories(settings.expandedLocalReposPaths()))
      } catch {
        // The last inspection's repositories are used.
      }
      const found = await inspectRepositories(githubApi(), teams, repositories.read().repositories)
      const saved = { repositories: found, inspectedAt: new Date().toISOString() }
      services.githubRepositories.write(saved)
      return { success: true, ...saved }
    } catch (error) {
      return failure(error)
    }
  })
  ipcMain.handle(
    IpcChannel.CloneGithubRepository,
    async (_event, org: unknown, name: unknown, targetPath: unknown) => {
      const typed = typeof targetPath === 'string' ? targetPath.trim() : ''
      const folder = expandPath(typed === '' ? settings.read().localReposPaths[0]! : typed, home)
      const result = await cloneRepository(String(org), String(name), folder, services.runGit)
      if (result.success) {
        try {
          repositories.write(scanRepositories(settings.expandedLocalReposPaths()))
        } catch {
          // The next inspection will find it.
        }
        // Remembered even when the folder is outside the local repositories paths.
        const saved = services.githubRepositories.read()
        const full = `${String(org)}/${String(name)}`.toLowerCase()
        services.githubRepositories.write({
          ...saved,
          repositories: saved.repositories.map((repository) =>
            repository.fullName.toLowerCase() === full
              ? { ...repository, status: 'cloned', localPath: result.path }
              : repository
          )
        })
      }
      return result
    }
  )
}
