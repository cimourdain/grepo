/**
 * The installer of `app-updates.ts` over electron-updater, which reads `latest.yml` /
 * `latest-linux.yml` of the latest GitHub release, downloads its package, checks its hash and
 * replaces the app. Nothing is downloaded unless asked.
 *
 * @example
 * const installer = electronInstaller(() => autoUpdater)
 */
import type { AppUpdater } from 'electron-updater'

import type { UpdateInstaller } from './app-updates'

/**
 * Wraps electron-updater.
 *
 * @param updater - gives electron-updater's updater, only read when an update is installed.
 */
export function electronInstaller(updater: () => AppUpdater): UpdateInstaller {
  return {
    async download(onProgress) {
      const autoUpdater = updater()
      autoUpdater.autoDownload = false
      autoUpdater.autoInstallOnAppQuit = false
      const progress = ({ percent }: { percent: number }): void => onProgress(Math.round(percent))
      autoUpdater.on('download-progress', progress)
      try {
        const result = await autoUpdater.checkForUpdates()
        if (!result?.isUpdateAvailable) throw new Error('The release has no update for this app.')
        await autoUpdater.downloadUpdate()
      } finally {
        autoUpdater.removeListener('download-progress', progress)
      }
    },
    restart() {
      const autoUpdater = updater()
      // A failure to install is an `error` event, not a throw.
      let failure: Error | null = null
      const failed = (error: Error): void => {
        failure = error
      }
      autoUpdater.once('error', failed)
      // Silent (the Windows installer keeps the installation folder), then starts the app again.
      autoUpdater.quitAndInstall(true, true)
      autoUpdater.removeListener('error', failed)
      if (failure) throw failure
    }
  }
}
