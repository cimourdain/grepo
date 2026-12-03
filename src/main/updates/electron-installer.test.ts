import { EventEmitter } from 'node:events'
import type { AppUpdater } from 'electron-updater'
import { describe, expect, it, vi } from 'vitest'

import { electronInstaller } from './electron-installer'

/** A fake of electron-updater. */
function fakeUpdater(isUpdateAvailable = true): EventEmitter & Record<string, unknown> {
  const updater = new EventEmitter() as EventEmitter & Record<string, unknown>
  updater['checkForUpdates'] = vi.fn(async () => ({ isUpdateAvailable }))
  updater['downloadUpdate'] = vi.fn(async () =>
    updater.emit('download-progress', { percent: 41.6 })
  )
  updater['quitAndInstall'] = vi.fn()
  return updater
}

const installerOf = (updater: object): ReturnType<typeof electronInstaller> =>
  electronInstaller(() => updater as unknown as AppUpdater)

describe('electronInstaller', () => {
  it('downloads the update, reporting the progress', async () => {
    const updater = fakeUpdater()
    const onProgress = vi.fn()
    await installerOf(updater).download(onProgress)
    expect(onProgress).toHaveBeenCalledWith(42)
    expect(updater['autoDownload']).toBe(false)
    expect(updater.listenerCount('download-progress')).toBe(0)
  })

  it('fails when the release has no update', async () => {
    const updater = fakeUpdater(false)
    await expect(installerOf(updater).download(vi.fn())).rejects.toThrow('no update')
    expect(updater['downloadUpdate']).not.toHaveBeenCalled()
  })

  it('restarts into the update', () => {
    const updater = fakeUpdater()
    installerOf(updater).restart()
    expect(updater['quitAndInstall']).toHaveBeenCalledWith(true, true)
  })

  it('throws when the update cannot be installed', () => {
    const updater = fakeUpdater()
    updater['quitAndInstall'] = vi.fn(() => updater.emit('error', new Error('Read-only folder')))
    expect(() => installerOf(updater).restart()).toThrow('Read-only folder')
  })
})
