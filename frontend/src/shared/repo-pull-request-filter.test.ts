import { describe, expect, it } from 'vitest'

import {
  hasPullRequestRange,
  parsePullRequestRange,
  passesPullRequestRange
} from './repo-pull-request-filter'

describe('pull request range', () => {
  it('parses bounds, dropping what is not a count', () => {
    expect(parsePullRequestRange(undefined)).toEqual({ min: null, max: null })
    expect(parsePullRequestRange({ min: '3', max: 'x' })).toEqual({ min: 3, max: null })
    expect(parsePullRequestRange({ min: -1, max: 2.4 })).toEqual({ min: null, max: 2 })
    expect(parsePullRequestRange({ min: '', max: 0 })).toEqual({ min: null, max: 0 })
  })

  it('keeps the counts between the bounds, both inclusive, each optional', () => {
    expect(hasPullRequestRange({ min: null, max: null })).toBe(false)
    expect(hasPullRequestRange({ min: 0, max: null })).toBe(true)
    const range = { min: 1, max: 3 }
    expect([0, 1, 3, 4].map((count) => passesPullRequestRange(count, range))).toEqual([
      false,
      true,
      true,
      false
    ])
    expect(passesPullRequestRange(99, { min: 2, max: null })).toBe(true)
    expect(passesPullRequestRange(0, { min: null, max: 0 })).toBe(true)
    expect(passesPullRequestRange(1, { min: null, max: 0 })).toBe(false)
  })
})
