/**
 * The app's new releases: asks GitHub for the latest one, and installs it where the app can replace
 * itself (the Linux AppImage and the Windows installed app, through electron-updater). Elsewhere the
 * release is downloaded by hand. The network and the installer are injected.
 *
 * @example
 * const updates = new AppUpdates({ currentVersion: '0.2.0', canInstall: true, fetch, installer })
 * await updates.check()
 * await updates.install()
 */
import { isNewerVersion, versionOfTag, type UpdateCheck } from '../../shared/app-update'
import type { Outcome } from '../../shared/ipc-contract'

/** The repository publishing the releases (`publish` in `electron-builder.yml`). */
const REPOSITORY = 'cimourdain/grepo'

/** How long GitHub is given to answer. */
const TIMEOUT_MS = 15_000

/** What downloads a release and replaces the app with it. */
export interface UpdateInstaller {
  /** Downloads the latest release; `onProgress` is told the percentage downloaded. */
  download(onProgress: (percent: number) => void): Promise<void>
  /** Quits, installs what was downloaded and starts the app again. */
  restart(): void
}

/** What the updates need. */
export interface AppUpdatesOptions {
  currentVersion: string
  /** Whether this build can replace itself (`canSelfInstall`). */
  canInstall: boolean
  fetch: typeof fetch
  installer: UpdateInstaller
}

/**
 * Tells whether the app can replace itself: only a packaged AppImage or Windows installed app.
 * The portable executable and unpacked builds can't.
 *
 * @param platform - the system.
 * @param env - the process's environment.
 * @param packaged - whether the app is packaged.
 */
export function canSelfInstall(
  platform: NodeJS.Platform,
  env: NodeJS.ProcessEnv,
  packaged: boolean
): boolean {
  if (!packaged) return false
  if (platform === 'linux') return Boolean(env['APPIMAGE'])
  return platform === 'win32' && !env['PORTABLE_EXECUTABLE_FILE']
}

/**
 * The readable part of a failure: electron-updater's messages carry whole responses after their
 * first line.
 *
 * @param error - what was thrown.
 */
function reason(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error)
  return message.split('\n')[0]!.slice(0, 300)
}

/** Checks for new releases and installs them. */
export class AppUpdates {
  private installing: Promise<Outcome> | null = null

  /** @param options - the version, what this build can do, and the injected system pieces. */
  constructor(private readonly options: AppUpdatesOptions) {}

  /** Asks GitHub for the latest release. */
  async check(): Promise<UpdateCheck> {
    try {
      const response = await this.options.fetch(
        `https://api.github.com/repos/${REPOSITORY}/releases/latest`,
        {
          headers: { Accept: 'application/vnd.github+json' },
          signal: AbortSignal.timeout(TIMEOUT_MS)
        }
      )
      if (!response.ok) throw new Error(`GitHub answered ${response.status}.`)
      const { tag_name: tag } = (await response.json()) as { tag_name?: unknown }
      const latestVersion = typeof tag === 'string' ? versionOfTag(tag) : null
      if (!latestVersion) throw new Error('The latest release has no version.')
      if (!isNewerVersion(latestVersion, this.options.currentVersion)) {
        return { status: 'up-to-date', latestVersion }
      }
      return {
        status: 'available',
        latestVersion,
        releaseUrl: `https://github.com/${REPOSITORY}/releases/tag/${encodeURIComponent(String(tag))}`,
        canInstall: this.options.canInstall
      }
    } catch (error) {
      return { status: 'error', message: `Could not check for updates: ${reason(error)}` }
    }
  }

  /**
   * Downloads the latest release, then restarts into it. A call made meanwhile shares the answer.
   *
   * @param onProgress - told the percentage downloaded.
   */
  install(onProgress: (percent: number) => void): Promise<Outcome> {
    this.installing ??= this.downloadAndRestart(onProgress).finally(() => {
      this.installing = null
    })
    return this.installing
  }

  /** @param onProgress - told the percentage downloaded. */
  private async downloadAndRestart(onProgress: (percent: number) => void): Promise<Outcome> {
    if (!this.options.canInstall) {
      return { success: false, message: 'This build cannot update itself.' }
    }
    try {
      await this.options.installer.download(onProgress)
      this.options.installer.restart()
      return { success: true }
    } catch (error) {
      return { success: false, message: `The update failed: ${reason(error)}` }
    }
  }
}
