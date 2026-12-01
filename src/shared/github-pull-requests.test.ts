import { describe, expect, it } from 'vitest'

import {
  DEFAULT_PULL_REQUESTS_QUERY,
  findLocalRepository,
  parseQuery,
  statusOf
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
