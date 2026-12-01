import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { ConfigLocation } from '../config/config-location'
import { PullRequestsStore } from './pull-requests-store'

let home: string

beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), 'grepo-prs-'))
})
afterEach(() => rmSync(home, { recursive: true, force: true }))

const found = (number: number): Record<string, unknown> => ({
  number,
  title: 'T',
  url: `https://github.com/example/api/pull/${number}`,
  author: 'a',
  status: 'success',
  draft: false,
  org: 'example',
  name: 'api',
  repositoryUrl: 'https://github.com/example/api'
})

describe('PullRequestsStore', () => {
  it('is empty at first, replaces the result at each write, and clears', () => {
    const store = new PullRequestsStore(new ConfigLocation(home))
    expect(store.read()).toEqual({ query: '', searchedAt: '', total: 0, pullRequests: [] })
    store.write({
      query: 'a',
      searchedAt: 'x',
      total: 2,
      pullRequests: [found(1), found(2)] as never
    })
    store.write({ query: 'b', searchedAt: 'y', total: 1, pullRequests: [found(3)] as never })
    expect(store.read().query).toBe('b')
    expect(store.read().pullRequests).toHaveLength(1)
    store.clear()
    expect(store.read().pullRequests).toEqual([])
  })
})
