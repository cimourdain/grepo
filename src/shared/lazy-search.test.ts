import { describe, expect, it } from 'vitest'

import { findReferencedRepositories, parseSearchMode, searchRepositories } from './lazy-search'
import type { Repository } from './repository'

/** Builds a repository; without an org, it has no GitHub remote. */
function repo(org: string | null, name: string, folderName = name): Repository {
  return {
    folderName,
    cleanName: name,
    cleanParts: [],
    branch: null,
    branchParts: [],
    pullRequests: [],
    tags: [],
    realName: org ? `${org}/${name}` : name,
    path: `/w/${org ?? 'local'}/${folderName}`,
    remoteUrl: null,
    github: org ? { host: 'github.com', org, name } : null,
    hasCircleci: false
  }
}

const repositories = [
  repo('Acme', 'shop-api'),
  repo('Acme', 'shop-web', 'web-checkout'),
  repo('Acme', 'tools'),
  repo('other', 'tools', 'other-tools'),
  repo('Acme', 'docs.site'),
  repo(null, 'notes'),
  repo('Acme', 'main')
]

/** The `org/folder` of what a text finds. */
const found = (text: string): string[] =>
  findReferencedRepositories(repositories, text).map((r) => r.path.replace('/w/', ''))

describe('findReferencedRepositories', () => {
  it.each([
    'https://github.com/acme/shop-api',
    'https://github.com/Acme/Shop-API/pull/42/files#diff-1',
    'See (https://github.com/acme/shop-api).',
    '[the PR](https://github.com/acme/shop-api/pull/1)',
    '<https://github.com/acme/shop-api/pull/1|the PR>',
    'git@github.com:acme/shop-api.git',
    'ssh://git@github.com:22/acme/shop-api.git',
    'github.com/acme/shop-api/issues',
    'https://api.github.com/repos/acme/shop-api/pulls',
    'https://app.circleci.com/pipelines/github/acme/shop-api?branch=main&filter=mine',
    'https://app.circleci.com/pipelines/gh/acme/shop-api/12/workflows/ab-12/jobs/3',
    'https://circleci.com/gh/acme/shop-api/123'
  ])('reads the repository of %s, and nothing else of the link', (text) => {
    expect(found(text)).toEqual(['Acme/shop-api'])
  })

  it('reads org/name, keeping to that org', () => {
    expect(found('deploy other/tools')).toEqual(['other/other-tools'])
    expect(found('https://github.com/acme/tools')).toEqual(['Acme/tools'])
    expect(found('https://github.com/elsewhere/tools')).toEqual([])
    expect(found('acme/unknown-repo')).toEqual([])
  })

  it('reads names alone: GitHub or folder name, with the punctuation of a text', () => {
    expect(found('tools')).toEqual(['Acme/tools', 'other/other-tools'])
    expect(found('Update **SHOP-API**, _web-checkout_ and docs.site.')).toEqual([
      'Acme/shop-api',
      'Acme/web-checkout',
      'Acme/docs.site'
    ])
    expect(found("shop-web's notes: src/shop-api/index.ts")).toEqual([
      'Acme/shop-api',
      'Acme/web-checkout',
      'local/notes'
    ])
    expect(found('shop-apis and myshop-api')).toEqual([])
  })

  it('reads a ticket as a whole', () => {
    const ticket = `Release checklist
      1. Merge https://github.com/acme/shop-web/pull/7
      2. Run https://app.circleci.com/pipelines/github/acme/shop-api?branch=tools
      3. Update notes (https://acme.atlassian.net/browse/SHOP-12)`
    expect(found(ticket)).toEqual(['Acme/shop-api', 'Acme/web-checkout', 'local/notes'])
  })

  it('reads the path of a link to another site', () => {
    expect(found('https://registry.example.com/images/shop-api?x=notes')).toEqual(['Acme/shop-api'])
  })

  it('keeps every repository without a text, none without a reference', () => {
    expect(found('  \n ')).toHaveLength(repositories.length)
    expect(found('nothing to see')).toEqual([])
  })
})

describe('search modes', () => {
  it('searches as the mode reads the text', () => {
    const text = '^shop-api$'
    expect(searchRepositories(repositories, text, 'regex').repositories).toHaveLength(1)
    expect(searchRepositories(repositories, '(', 'regex').error).not.toBe('')
    expect(searchRepositories(repositories, '(', 'lazy')).toEqual({ repositories: [], error: '' })
  })

  it('reads an unknown mode as a regular expression', () => {
    expect([parseSearchMode('lazy'), parseSearchMode(undefined)]).toEqual(['lazy', 'regex'])
  })
})
