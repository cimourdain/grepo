/**
 * Electron main-process entry point: creates the window (locked down: context isolation, no Node
 * integration, sandboxed renderer), wires the stores and the IPC handlers, and opens only
 * `https:` links outside the app.
 */
import { electronApp, optimizer } from '@electron-toolkit/utils'
import { spawn } from 'node:child_process'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import { app, BrowserWindow, Notification, safeStorage, shell, type Tray } from 'electron'
import { autoUpdater } from 'electron-updater'

import { APP_BACKGROUND_COLOR } from '../shared/app-theme'
import {
  notificationOf,
  repositoriesRoute,
  repositoryKeys,
  type FoundPullRequest
} from '../shared/github-pull-requests'
import { appDisplayName } from '../shared/app-identity'
import { IpcEvent } from '../shared/ipc-contract'
import { loadAppIcon, loadWindowIcon } from './desktop/app-icon'
import { createTray, installDesktopIntegration } from './desktop/desktop-integration'
import { appFlavor } from './desktop/app-flavor'
import { guiPath } from './desktop/gui-path'
import { linuxWindowClass } from './desktop/linux-desktop-entry'
import { ConfigLocation, LEGACY_APP_NAME, migrateLegacyConfig } from './config/config-location'
import { SettingsStore } from './config/settings-store'
import { GithubRepositoriesStore } from './github/github-repositories-store'
import { PullRequestSettingsStore } from './github/pull-request-settings-store'
import { PullRequestsStore } from './github/pull-requests-store'
import { SettingsExchange } from './settings-exchange/settings-exchange'
import { GithubOrgsStore } from './github/github-orgs-store'
import { runGit } from './repositories/clone-repository'
import { GithubAuthStore } from './github/github-auth-store'
import { registerIpcHandlers } from './ipc/register'
import { PresetStore } from './presets/preset-store'
import { ImageLoader } from './repositories/image-loader'
import { RemoteImages } from './repositories/remote-images'
import { RepositoryStore } from './repositories/repository-store'
import { resizeImage } from './repositories/resize-image'
import { RulesStore } from './repositories/rules-store'
import { ViewsStore } from './repositories/views-store'
import { CustomThemesStore } from './themes/custom-themes-store'
import { AppUpdates, canSelfInstall } from './updates/app-updates'
import { electronInstaller } from './updates/electron-installer'
import { isExternalLinkAllowed } from './window/external-links'

/**
 * Opens a workspace file in VS Code, through its `code` command.
 *
 * @param workspaceFile - the file's path.
 * @throws when `code` is not installed or can't start.
 */
function openInVsCode(workspaceFile: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn('code', [workspaceFile], { detached: true, stdio: 'ignore' })
    child.once('error', (error) =>
      reject(
        (error as NodeJS.ErrnoException).code === 'ENOENT'
          ? new Error('The `code` command was not found: install VS Code or add it to the PATH.')
          : error
      )
    )
    child.once('spawn', () => {
      child.unref()
      resolve()
    })
  })
}

/** The tray icon, kept so that it isn't garbage-collected. */
let tray: Tray | null = null

/** Shows the main window: brings the open one forward, or creates it. */
function showWindow(): void {
  const [window] = BrowserWindow.getAllWindows()
  if (!window) return createWindow()
  if (window.isMinimized()) window.restore()
  window.show()
  window.focus()
}

/**
 * Shows the window and sends its page to an address, once the page has loaded.
 *
 * @param path - the address, for example `/repos?repos=example/api`.
 */
function navigateTo(path: string): void {
  showWindow()
  const [window] = BrowserWindow.getAllWindows()
  if (!window) return
  const send = (): void => {
    if (!window.isDestroyed()) window.webContents.send(IpcEvent.Navigate, path)
  }
  if (window.webContents.isLoading()) window.webContents.once('did-finish-load', send)
  else send()
}

/** The notifications shown, kept so that they aren't garbage-collected before a click. */
const notifications = new Set<Notification>()

/**
 * Notifies new pull requests; a click opens the Repos page filtered on their repositories.
 *
 * @param pullRequests - the new pull requests.
 */
function notifyNewPullRequests(pullRequests: FoundPullRequest[]): void {
  if (!Notification.isSupported()) return
  const notification = new Notification({ ...notificationOf(pullRequests), icon: loadWindowIcon() })
  notifications.add(notification)
  notification.on('click', () => navigateTo(repositoriesRoute(repositoryKeys(pullRequests))))
  notification.on('close', () => notifications.delete(notification))
  notification.show()
}

/** Creates the main window. */
function createWindow(): void {
  const window = new BrowserWindow({
    title: appDisplayName(appFlavor()),
    width: 1200,
    height: 800,
    show: false,
    autoHideMenuBar: true,
    backgroundColor: APP_BACKGROUND_COLOR,
    // The title bar is drawn by the app (`AppTitleBar.vue`), with its icon and the window's
    // buttons: desktops such as GNOME show no icon in theirs. macOS keeps its own buttons.
    ...(process.platform === 'darwin' ? { titleBarStyle: 'hidden' as const } : { frame: false }),
    // The window's icon (the taskbar's), at a size every system accepts.
    icon: loadWindowIcon(),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false
    }
  })
  window.on('ready-to-show', () => window.show())
  // The title bar's maximize button follows the window, however it is maximized.
  const sendMaximized = (maximized: boolean): void => {
    if (!window.isDestroyed()) window.webContents.send(IpcEvent.WindowMaximizedChanged, maximized)
  }
  window.on('maximize', () => sendMaximized(true))
  window.on('unmaximize', () => sendMaximized(false))
  window.webContents.setWindowOpenHandler(({ url }) => {
    if (isExternalLinkAllowed(url)) void shell.openExternal(url)
    return { action: 'deny' }
  })
  // The window itself never navigates away from the app.
  window.webContents.on('will-navigate', (event, url) => {
    if (url !== window.webContents.getURL()) event.preventDefault()
  })
  if (process.env.ELECTRON_RENDERER_URL && !app.isPackaged) {
    void window.loadURL(process.env.ELECTRON_RENDERER_URL)
  } else {
    void window.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

// The app's data folder is `~/.config/grepo`, the default configuration folder.
app.setName('grepo')
// A local build or development run is another application to the Linux desktop than a release.
if (process.platform === 'linux') app.setDesktopName(`${linuxWindowClass(appFlavor())}.desktop`)
// An app started from the macOS Finder doesn't see `code`: see `desktop/gui-path.ts`.
if (process.platform === 'darwin') process.env.PATH = guiPath(process.platform, process.env.PATH)

void app.whenReady().then(() => {
  electronApp.setAppUserModelId('com.grepo.app')
  app.on('browser-window-created', (_event, window) => optimizer.watchWindowShortcuts(window))

  const home = homedir()
  const appData = app.getPath('appData')
  const configDir = join(appData, 'grepo')
  // The app was renamed: bring the configuration of its former name along, once.
  migrateLegacyConfig(join(appData, LEGACY_APP_NAME), configDir)
  const location = new ConfigLocation(home, configDir)
  const settings = new SettingsStore(location, home)
  const rules = new RulesStore(location)
  const views = new ViewsStore(location)
  const presets = new PresetStore(location)
  const themes = new CustomThemesStore(location)
  registerIpcHandlers({
    home,
    location,
    settings,
    repositories: new RepositoryStore(location),
    rules,
    githubOrgs: new GithubOrgsStore(location),
    githubRepositories: new GithubRepositoriesStore(location),
    pullRequests: new PullRequestsStore(location),
    pullRequestSettings: new PullRequestSettingsStore(location),
    onNewPullRequests: notifyNewPullRequests,
    githubFetch: (input, init) => fetch(input, init),
    runGit,
    views,
    themes,
    images: new ImageLoader(
      home,
      new RemoteImages(
        join(app.getPath('userData'), 'remote-images'),
        (input, init) => fetch(input, init),
        resizeImage
      )
    ),
    presets,
    exchange: new SettingsExchange({ settings, rules, views, presets, themes }),
    github: new GithubAuthStore(location, {
      // The asynchronous API: the synchronous one is deprecated.
      isEncryptionAvailable: () => safeStorage.isAsyncEncryptionAvailable(),
      encrypt: (text) => safeStorage.encryptStringAsync(text),
      decrypt: (data) => safeStorage.decryptStringAsync(data),
      fetch: (input, init) => fetch(input, init)
    }),
    updates: new AppUpdates({
      currentVersion: app.getVersion(),
      canInstall: canSelfInstall(process.platform, process.env, app.isPackaged),
      fetch: (input, init) => fetch(input, init),
      installer: electronInstaller(() => autoUpdater),
      onAvailableChange: (update) => {
        for (const window of BrowserWindow.getAllWindows()) {
          window.webContents.send(IpcEvent.AvailableUpdateChanged, update)
        }
      }
    }),
    actionEnvironment: {
      openUrl: (url) => shell.openExternal(url),
      openWorkspace: openInVsCode,
      workspaceDirectory: join(tmpdir(), 'grepo', 'workspaces')
    }
  })
  installDesktopIntegration()
  // macOS ignores a window's icon: the Dock's is set apart, a build having its bundle's.
  if (appFlavor() === 'dev') app.dock?.setIcon(loadAppIcon())
  tray = createTray({ onOpen: showWindow, onQuit: () => app.quit() })
  app.on('before-quit', () => tray?.destroy())
  createWindow()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
