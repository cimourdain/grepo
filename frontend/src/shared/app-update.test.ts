import { describe, expect, it } from 'vitest'

import { isNewerVersion, versionOfTag } from './app-update'

describe('versionOfTag', () => {
  it.each(['grepo-v0.3.0', 'v0.3.0', '0.3.0'])('reads the version of %s', (tag) => {
    expect(versionOfTag(tag)).toBe('0.3.0')
  })

  it('refuses a tag without a version', () => {
    expect(versionOfTag('nightly')).toBeNull()
  })
})

describe('isNewerVersion', () => {
  it.each([
    ['0.3.0', '0.2.9', true],
    ['0.10.0', '0.9.0', true],
    ['1.0.0', '0.9.9', true],
    ['0.2.0', '0.2.0', false],
    ['0.1.9', '0.2.0', false]
  ])('%s after %s: %s', (version, than, expected) => {
    expect(isNewerVersion(version, than)).toBe(expected)
  })
})
