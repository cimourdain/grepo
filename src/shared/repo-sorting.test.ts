import { describe, expect, it } from 'vitest'

import type { Repository } from './repository'
import {
  parseSort,
  sortRepositories,
  sortRows,
  withMovedSortKey,
  withSortDirection,
  withSortKey
} from './repo-sorting'

const repo = (cleanName: string, prs: number): Repository =>
  ({
    cleanName,
    path: `/w/${cleanName}`,
    pullRequests: Array.from({ length: prs }, (_, i) => ({
      number: i,
      title: '',
      url: '',
      draft: false
    }))
  }) as unknown as Repository

describe('repo sorting', () => {
  it('parses a sort, dropping what is invalid or repeated', () => {
    expect(parseSort(undefined)).toEqual([{ key: 'name', direction: 'asc' }])
    expect(parseSort([])).toEqual([])
    expect(
      parseSort([
        { key: 'pullRequests', direction: 'desc' },
        { key: 'nope' },
        { key: 'pullRequests', direction: 'asc' },
        { key: 'name', direction: 'sideways' },
        null
      ])
    ).toEqual([
      { key: 'pullRequests', direction: 'desc' },
      { key: 'name', direction: 'asc' }
    ])
  })

  it('sorts on the first criterion, then breaks ties with the next', () => {
    const repositories = [repo('B', 1), repo('a', 3), repo('C', 3), repo('d', 0)]
    const names = (sort: Parameters<typeof sortRepositories>[1]): string[] =>
      sortRepositories(repositories, sort).map((r) => r.cleanName)
    expect(names([{ key: 'name', direction: 'asc' }])).toEqual(['a', 'B', 'C', 'd'])
    expect(names([{ key: 'name', direction: 'desc' }])).toEqual(['d', 'C', 'B', 'a'])
    expect(
      names([
        { key: 'pullRequests', direction: 'desc' },
        { key: 'name', direction: 'asc' }
      ])
    ).toEqual(['a', 'C', 'B', 'd'])
    expect(names([])).toEqual(['B', 'a', 'C', 'd'])
  })

  it('lists, turns on and off, reverses and moves the criteria', () => {
    const sort = parseSort(undefined)
    expect(sortRows(sort)).toEqual([
      { key: 'name', direction: 'asc', active: true },
      { key: 'pullRequests', direction: 'desc', active: false }
    ])
    const both = withSortKey(sort, 'pullRequests', true)
    expect(both.map((c) => c.key)).toEqual(['name', 'pullRequests'])
    expect(withMovedSortKey(both, 'pullRequests', -1).map((c) => c.key)).toEqual([
      'pullRequests',
      'name'
    ])
    expect(withMovedSortKey(both, 'name', -1).map((c) => c.key)).toEqual(['name', 'pullRequests'])
    expect(withSortDirection(both, 'name', 'desc')[0]).toEqual({ key: 'name', direction: 'desc' })
    expect(withSortKey(both, 'name', false)).toEqual([{ key: 'pullRequests', direction: 'desc' }])
  })
})
