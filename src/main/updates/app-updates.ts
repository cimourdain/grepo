/**
 * The app's new releases: asks GitHub for the latest one, and installs it where the app can replace
 * itself (the Linux AppImage and the Windows installed app, through electron-updater). Elsewhere the
 * release is downloaded by hand. Checks also run in the background at a set frequency. The newer
 * release the last successful check found is kept (in memory) and reported when it changes. The
 * network, the installer and the clock are injected.
 *
 * @example
 * const updates = new AppUpdates({ currentVersion: '0.2.0', canInstall: true, fetch, installer })
 * updates.schedule(12) // checks now, then every 12 hours
 * await updates.check()
 * await updates.install()
 */
import {
  isNewerVersion,
  versionOfTag,
  type AvailableUpdate,
  type UpdateCheck
} from '../../shared/app-update'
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
  /** Told when the known newer release changes (`null`: there is none anymore). */
  onAvailableChange?: (update: AvailableUpdate | null) => void
  setInterval?: (callback: () => void, ms: number) => unknown
  clearInterval?: (timer: unknown) => void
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

  private timer: unknown = null
  private found: AvailableUpdate | null = null

  /** @param options - the version, what this build can do, and the injected system pieces. */
  constructor(private readonly options: AppUpdatesOptions) {}

  /** The newer release the last successful check found, `null` when none. */
  available(): AvailableUpdate | null {
    return this.found
  }

  /**
   * Starts, restarts or stops the background checks. When there is a frequency, a check runs right
   * away too.
   *
   * @param hours - the hours between two checks; `null`: never.
   */
  schedule(hours: number | null): void {
    if (this.timer !== null) {
      const clear =
        this.options.clearInterval ?? ((timer) => clearInterval(timer as NodeJS.Timeout))
      clear(this.timer)
      this.timer = null
    }
    if (hours === null) return
    const set = this.options.setInterval ?? ((callback, ms) => setInterval(callback, ms))
    this.timer = set(() => void this.check(), hours * 3_600_000)
    ;(this.timer as { unref?: () => void } | null)?.unref?.()
    void this.check()
  }

  /** Asks GitHub for the latest release, and remembers it when it is newer. */
  async check(): Promise<UpdateCheck> {
    const result = await this.ask()
    // A failed check says nothing: what was found before is kept.
    if (result.status !== 'error') this.remember(result.status === 'available' ? result : null)
    return result
  }

  /** @param found - the newer release, `null` when there is none. */
  private remember(found: AvailableUpdate | null): void {
    if (found?.latestVersion === this.found?.latestVersion) return
    this.found = found
    this.options.onAvailableChange?.(found)
  }

  /** Asks GitHub for the latest release. */
  private async ask(): Promise<UpdateCheck> {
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
