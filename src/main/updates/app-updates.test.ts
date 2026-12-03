import { describe, expect, it, vi } from 'vitest'

import { AppUpdates, canSelfInstall, type AppUpdatesOptions } from './app-updates'

/** Updates of version 0.2.0, GitHub answering `body`. */
function updates(
  body: unknown,
  overrides: Partial<AppUpdatesOptions> = {},
  status = 200
): AppUpdates {
  return new AppUpdates({
    currentVersion: '0.2.0',
    canInstall: true,
    fetch: async () => new Response(JSON.stringify(body), { status }),
    installer: { download: vi.fn(async () => {}), restart: vi.fn() },
    ...overrides
  })
}

describe('canSelfInstall', () => {
  it.each([
    ['linux', { APPIMAGE: '/opt/Grepo.AppImage' }, true, true],
    ['linux', {}, true, false],
    ['win32', {}, true, true],
    ['win32', { PORTABLE_EXECUTABLE_FILE: 'C:\\Grepo.exe' }, true, false],
    ['win32', {}, false, false],
    ['darwin', {}, true, false]
  ] as const)('%s %o packaged=%s: %s', (platform, env, packaged, expected) => {
    expect(canSelfInstall(platform, env, packaged)).toBe(expected)
  })
})

describe('AppUpdates.check', () => {
  it('finds a newer release', async () => {
    expect(await updates({ tag_name: 'grepo-v0.3.0' }).check()).toEqual({
      status: 'available',
      latestVersion: '0.3.0',
      releaseUrl: 'https://github.com/cimourdain/grepo/releases/tag/grepo-v0.3.0',
      canInstall: true
    })
  })

  it('says when the app is up to date', async () => {
    expect(await updates({ tag_name: 'grepo-v0.2.0' }).check()).toEqual({
      status: 'up-to-date',
      latestVersion: '0.2.0'
    })
  })

  it.each([
    [{}, 403, 'GitHub answered 403.'],
    [{}, 200, 'The latest release has no version.']
  ])('explains a failure', async (body, status, message) => {
    expect(await updates(body, {}, status).check()).toEqual({
      status: 'error',
      message: `Could not check for updates: ${message}`
    })
  })
})

describe('AppUpdates.install', () => {
  it('downloads then restarts, once for concurrent calls', async () => {
    const installer = { download: vi.fn(async () => {}), restart: vi.fn() }
    const subject = updates({}, { installer })
    const outcomes = await Promise.all([subject.install(vi.fn()), subject.install(vi.fn())])
    expect(outcomes).toEqual([{ success: true }, { success: true }])
    expect(installer.download).toHaveBeenCalledTimes(1)
    expect(installer.restart).toHaveBeenCalledTimes(1)
  })

  it('reports the first line of a failure, and does not restart', async () => {
    const installer = {
      download: vi.fn(async () => {
        throw new Error('Cannot find latest.yml\nXML: …')
      }),
      restart: vi.fn()
    }
    expect(await updates({}, { installer }).install(vi.fn())).toEqual({
      success: false,
      message: 'The update failed: Cannot find latest.yml'
    })
    expect(installer.restart).not.toHaveBeenCalled()
  })

  it('refuses on a build that cannot replace itself', async () => {
    const installer = { download: vi.fn(async () => {}), restart: vi.fn() }
    const outcome = await updates({}, { canInstall: false, installer }).install(vi.fn())
    expect(outcome.success).toBe(false)
    expect(installer.download).not.toHaveBeenCalled()
  })
})
