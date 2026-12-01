import { describe, expect, it } from 'vitest'

import {
  DEFAULT_PULL_REQUESTS_QUERY,
  findLocalRepository,
  newPullRequests,
  notificationOf,
  parseQuery,
  parseRepositoriesQuery,
  repositoriesRoute,
  repositoryKeys,
  statusOf,
  type FoundPullRequest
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
