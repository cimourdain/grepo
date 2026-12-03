import { describe, expect, it } from 'vitest'

import { guiPath } from './gui-path'

describe('guiPath', () => {
  it('adds the usual command folders after the ones of macOS', () => {
    expect(guiPath('darwin', '/usr/bin:/bin')).toBe(
      '/usr/bin:/bin:/usr/local/bin:/opt/homebrew/bin'
    )
  })

  it('does not repeat a folder already there', () => {
    expect(guiPath('darwin', '/opt/homebrew/bin:/usr/bin')).toBe(
      '/opt/homebrew/bin:/usr/bin:/usr/local/bin'
    )
  })

  it('works without a PATH', () => {
    expect(guiPath('darwin')).toBe('/usr/local/bin:/opt/homebrew/bin')
  })

  it.each(['linux', 'win32'] as const)('leaves the PATH of %s as it is', (platform) => {
    expect(guiPath(platform, '/usr/bin')).toBe('/usr/bin')
  })
})
