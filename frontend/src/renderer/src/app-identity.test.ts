import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.resetModules()
})

/** The module as loaded under the current stubs. */
async function load(): Promise<typeof import('./app-identity')> {
  vi.resetModules()
  return import('./app-identity')
}

describe('app identity of the page', () => {
  it('gives a release, a local build and the dev server their own name and icon', async () => {
    vi.stubGlobal('__LOCAL_BUILD__', false)
    const release = await load()
    vi.stubGlobal('__LOCAL_BUILD__', true)
    const local = await load()
    vi.stubEnv('MODE', 'development')
    const dev = await load()
    expect([release.appName, local.appName, dev.appName]).toEqual([
      'Grepo',
      'Grepo - Local Build',
      'Grepo - DEV'
    ])
    expect(new Set([release.appIcon, local.appIcon, dev.appIcon]).size).toBe(3)
  })
})
