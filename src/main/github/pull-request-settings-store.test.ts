import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { ConfigLocation } from '../config/config-location'
import { PullRequestSettingsStore } from './pull-request-settings-store'

let home: string

beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), 'grepo-prsettings-'))
})
afterEach(() => rmSync(home, { recursive: true, force: true }))

describe('PullRequestSettingsStore', () => {
  it('has the defaults, saves valid settings and refuses invalid ones', () => {
    const store = new PullRequestSettingsStore(new ConfigLocation(home))
    expect(store.read().refreshMinutes).toBeNull()
    expect(store.read().query).toContain('review-requested:@me')

    expect(store.write({ query: 'is:pr author:@me', refreshMinutes: 10 })).toEqual({
      success: true
    })
    expect(store.read()).toEqual({ query: 'is:pr author:@me', refreshMinutes: 10 })

    expect(store.write({ query: '', refreshMinutes: 10 })).toMatchObject({ success: false })
    expect(store.write({ query: 'x', refreshMinutes: 0 })).toMatchObject({ success: false })
    expect(store.write({ query: 'x', refreshMinutes: '' })).toEqual({ success: true })
    expect(store.read().refreshMinutes).toBeNull()
  })
})
