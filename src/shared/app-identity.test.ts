import { describe, expect, it } from 'vitest'

import { appDisplayName, appIconName } from './app-identity'

describe('app identity', () => {
  it('marks a local build and a development run, not a release', () => {
    expect(appDisplayName('release')).toBe('Grepo')
    expect(appDisplayName('local')).toBe('Grepo - Local Build')
    expect(appDisplayName('dev')).toBe('Grepo - DEV')
    expect(appIconName('release')).toBe('app-icon')
    expect(appIconName('local')).toBe('app-icon-local')
    expect(appIconName('dev')).toBe('app-icon-dev')
  })
})
