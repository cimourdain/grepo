import { describe, expect, it } from 'vitest'

import {
  arrangePullRequests,
  DEFAULT_PULL_REQUESTS_QUERY,
  findLocalRepository,
  newPullRequests,
  notificationOf,
  parseQuery,
  parseRepositoriesQuery,
  repositoriesRoute,
  repositoryKeys,
  statusOf,
  type FoundPullRequest,
  type ListedPullRequest,
  type PullRequestFilter
} from './github-pull-requests'

describe('github pull requests helpers', () => {
  it('has the documented default query', () => {
    expect(DEFAULT_PULL_REQUESTS_QUERY).toBe(
      'is:pr (review-requested:@me OR author:@me) state:open archived:false sort:updated-desc -draft:true status:success -review:approved'
    )
  })

  it('maps the checks state to a status', () => {
    expect(statusOf('SUCCESS')).toBe('success')
    expect(statusOf('FAILURE')).toBe('failure')
    expect(statusOf('ERROR')).toBe('error')
    expect(statusOf('PENDING')).toBe('pending')
    expect(statusOf('EXPECTED')).toBe('pending')
    expect(statusOf(undefined)).toBe('none')
  })

  it('accepts a non-empty query of reasonable length only', () => {
    expect(parseQuery('  is:pr  ')).toBe('is:pr')
    expect(parseQuery('   ')).toBeNull()
    expect(parseQuery(3)).toBeNull()
    expect(parseQuery('x'.repeat(501))).toBeNull()
  })

  it('finds the local repository of a remote one, ignoring case', () => {
    const repositories = [
      { github: null, id: 0 },
      { github: { org: 'Example', name: 'API' }, id: 1 }
    ]
    expect(findLocalRepository(repositories, 'example', 'api')?.id).toBe(1)
    expect(findLocalRepository(repositories, 'example', 'web')).toBeUndefined()
  })
})

const found = (org: string, name: string, number: number): FoundPullRequest => ({
  number,
  title: 't',
  url: `https://github.com/${org}/${name}/pull/${number}`,
  author: 'a',
  status: 'success',
  draft: false,
  org,
  name,
  repositoryUrl: `https://github.com/${org}/${name}`
})

describe('new pull requests', () => {
  it('finds what the previous fetch did not have, and the repositories concerned', () => {
    const before = [found('example', 'api', 1)]
    const now = [found('example', 'api', 1), found('Example', 'API', 2), found('example', 'web', 3)]
    const fresh = newPullRequests(before, now)
    expect(fresh.map((pr) => pr.number)).toEqual([2, 3])
    expect(repositoryKeys(fresh)).toEqual(['example/api', 'example/web'])
    expect(newPullRequests(now, now)).toEqual([])
  })

  it('writes the notification, naming at most three repositories', () => {
    expect(notificationOf([found('example', 'api', 1)])).toEqual({
      title: 'New pull request',
      body: '1 new pull request in example/api'
    })
    const many = ['a', 'b', 'c', 'd', 'e'].map((name, i) => found('o', name, i))
    expect(notificationOf(many)).toEqual({
      title: 'New pull requests',
      body: '5 new pull requests in o/a, o/b, o/c and 2 more'
    })
  })

  it('goes to the Repos page filtered on repositories, and reads the address back', () => {
    const route = repositoriesRoute(['example/api', 'example/web'])
    expect(route).toBe('/repos?repos=example%2Fapi%2Cexample%2Fweb')
    const query = new URL(route, 'http://x').searchParams.get('repos')
    expect(parseRepositoriesQuery(query)).toEqual(['example/api', 'example/web'])
    expect(parseRepositoriesQuery(['A/B', 'ignored'])).toEqual(['a/b'])
    expect(parseRepositoriesQuery('nope,a b/c,a/b/c,ok/ok')).toEqual(['ok/ok'])
    expect(parseRepositoriesQuery(undefined)).toEqual([])
  })
})

describe('arrangePullRequests', () => {
  const make = (
    number: number,
    title: string,
    org: string,
    author: string,
    status: ListedPullRequest['status'],
    profile: string
  ): ListedPullRequest => ({
    number,
    title,
    url: `https://x/${number}`,
    author,
    status,
    draft: false,
    org,
    name: 'repo',
    repositoryUrl: '',
    nameParts: [],
    tags: number === 3 ? ['backend'] : [],
    profile
  })
  const all = [
    make(1, 'Fix login', 'zeta', 'bob', 'success', 'a'),
    make(2, 'Add cache', 'alpha', 'alice', 'failure', 'b'),
    make(3, 'Bump deps', 'mid', 'carol', 'success', 'a')
  ]
  const nothing: PullRequestFilter = { text: '', status: 'all', profile: 'all' }

  it('keeps the fetched order, and sorts on request without touching the list', () => {
    expect(arrangePullRequests(all, nothing, 'fetched').map((p) => p.number)).toEqual([1, 2, 3])
    expect(arrangePullRequests(all, nothing, 'repository').map((p) => p.number)).toEqual([2, 3, 1])
    expect(arrangePullRequests(all, nothing, 'title').map((p) => p.number)).toEqual([2, 3, 1])
    expect(arrangePullRequests(all, nothing, 'author').map((p) => p.number)).toEqual([2, 1, 3])
    expect(all.map((p) => p.number)).toEqual([1, 2, 3])
  })

  it('filters on the text, the status and the profile', () => {
    const run = (filter: Partial<PullRequestFilter>): number[] =>
      arrangePullRequests(all, { ...nothing, ...filter }, 'fetched').map((p) => p.number)
    expect(run({ text: 'CACHE' })).toEqual([2])
    expect(run({ text: 'alpha/repo' })).toEqual([2])
    expect(run({ text: '#3' })).toEqual([3])
    expect(run({ text: 'backend' })).toEqual([3])
    expect(run({ status: 'success' })).toEqual([1, 3])
    expect(run({ profile: 'b' })).toEqual([2])
    expect(run({ profile: 'a', status: 'success', text: 'bump' })).toEqual([3])
  })
})
