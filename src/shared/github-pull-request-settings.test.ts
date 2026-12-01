import { describe, expect, it } from 'vitest'

import {
  DEFAULT_PULL_REQUEST_SETTINGS,
  parsePullRequestSettings,
  validatePullRequestSettings
} from './github-pull-request-settings'
import { DEFAULT_PULL_REQUESTS_QUERY } from './github-pull-requests'

describe('pull request settings', () => {
  it('defaults to the default query and no automatic refresh', () => {
    expect(DEFAULT_PULL_REQUEST_SETTINGS).toEqual({
      query: DEFAULT_PULL_REQUESTS_QUERY,
      refreshMinutes: null
    })
    expect(parsePullRequestSettings(undefined)).toEqual(DEFAULT_PULL_REQUEST_SETTINGS)
  })

  it('parses what is saved, tolerating text and rubbish', () => {
    expect(parsePullRequestSettings({ query: ' is:pr ', refreshMinutes: '15' })).toEqual({
      query: 'is:pr',
      refreshMinutes: 15
    })
    expect(parsePullRequestSettings({ query: '  ', refreshMinutes: 'soon' })).toEqual(
      DEFAULT_PULL_REQUEST_SETTINGS
    )
    expect(parsePullRequestSettings({ refreshMinutes: '' }).refreshMinutes).toBeNull()
  })

  it('explains what is wrong', () => {
    expect(validatePullRequestSettings({ query: 'is:pr', refreshMinutes: null })).toBe('')
    expect(validatePullRequestSettings({ query: 'is:pr', refreshMinutes: 30 })).toBe('')
    expect(validatePullRequestSettings({ query: ' ', refreshMinutes: null })).toMatch(/query/)
    expect(validatePullRequestSettings({ query: 'is:pr', refreshMinutes: 0 })).toMatch(/between/)
    expect(validatePullRequestSettings({ query: 'is:pr', refreshMinutes: 5000 })).toMatch(/between/)
  })
})
