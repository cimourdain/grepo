import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import type { FoundPullRequest } from '../../shared/github-pull-requests'
import type { Repository } from '../../shared/repository'
import { ConfigLocation } from '../config/config-location'
import { decorateInventory, decoratePullRequests } from './decorate-repositories'
import { ImageLoader } from './image-loader'
import { RulesStore } from './rules-store'

let home: string

beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), 'grepo-rules-'))
})
afterEach(() => rmSync(home, { recursive: true, force: true }))

describe('RulesStore', () => {
  it('saves valid rules and refuses invalid ones', () => {
    const store = new RulesStore(new ConfigLocation(home))
    expect(store.read()).toEqual({ namingRules: [], branchRules: [], tagRules: [], tagStyles: {} })
    const rules = {
      namingRules: [{ search: '^a', type: 'text', value: 'B' }],
      branchRules: [{ search: '^feature/', type: 'text', value: 'F/' }],
      tagRules: [{ search: 'x', tags: ['t'], target: 'org' }],
      tagStyles: { t: { background: '#112233' } }
    }
    expect(store.write(rules)).toEqual({ success: true })
    expect(store.read()).toEqual(rules)
    expect(store.write({ namingRules: [{ search: '(', type: 'text', value: '' }] })).toMatchObject({
      success: false
    })
    expect(store.read()).toEqual(rules)
  })
})

describe('ImageLoader', () => {
  it('reads an image as a data URL, and refuses what is not one', () => {
    writeFileSync(join(home, 'a.png'), Buffer.from([1, 2, 3]))
    writeFileSync(join(home, 'a.txt'), 'x')
    const loader = new ImageLoader(home)
    expect(loader.load('${HOME}/a.png')).toBe('data:image/png;base64,AQID')
    expect(loader.load(join(home, 'a.txt'))).toBeNull()
    expect(loader.load(join(home, 'missing.png'))).toBeNull()
  })
})

describe('decorateInventory', () => {
  it('gives names (with image data) and tags from the rules', () => {
    writeFileSync(join(home, 'sl.png'), Buffer.from([1]))
    const repository: Repository = {
      folderName: 'shop-checkout-payment-web',
      cleanName: 'x',
      cleanParts: [],
      branch: null,
      branchParts: [],
      pullRequests: [],
      tags: [],
      realName: 'example/shop-checkout-payment-web',
      path: '/w/x',
      remoteUrl: null,
      github: null,
      hasCircleci: false
    }
    const inventory = decorateInventory(
      { repositories: [repository], scannedPaths: ['/w'], scannedAt: '' },
      {
        namingRules: [
          { search: 'checkout-payment', type: 'text', value: 'Pay' },
          { search: '^shop-', type: 'image', value: join(home, 'sl.png') }
        ],
        branchRules: [{ search: '^feature/', type: 'text', value: 'F/' }],
        tagRules: [
          { search: '-web$', tags: ['frontend'], target: 'name' },
          { search: '^feature/', tags: ['wip'], target: 'branch' }
        ],
        tagStyles: {}
      },
      new ImageLoader(home),
      () => 'feature/login-form'
    )
    const [decorated] = inventory.repositories
    expect(decorated!.cleanName).toBe('Pay Web')
    expect(decorated!.cleanParts[0]).toMatchObject({
      type: 'image',
      src: 'data:image/png;base64,AQ=='
    })
    expect(decorated!.tags).toEqual(['frontend', 'wip'])
    expect(decorated!.branch).toBe('feature/login-form')
    expect(decorated!.branchParts).toEqual([{ type: 'text', text: 'F/login-form' }])
  })
})

describe('pull requests and the rules', () => {
  const found = (org: string, name: string, number: number): FoundPullRequest => ({
    number,
    title: `PR ${number}`,
    url: `https://github.com/${org}/${name}/pull/${number}`,
    author: 'a',
    status: 'success',
    draft: false,
    org,
    name,
    repositoryUrl: `https://github.com/${org}/${name}`
  })
  const local: Repository = {
    folderName: 'shop-web',
    cleanName: 'x',
    cleanParts: [],
    branch: 'feature/x',
    branchParts: [],
    pullRequests: [],
    tags: [],
    realName: 'Example/shop-web',
    path: '/w/shop-web',
    remoteUrl: null,
    github: { host: 'github.com', org: 'Example', name: 'shop-web' },
    hasCircleci: false
  }
  const rules = {
    namingRules: [{ search: '^shop-', type: 'text' as const, value: 'S ' }],
    branchRules: [],
    tagRules: [
      { search: '-web$', tags: ['frontend'], target: 'name' as const },
      { search: '^example/', tags: ['example'], target: 'org-name' as const },
      { search: '^feature/', tags: ['wip'], target: 'branch' as const }
    ],
    tagStyles: {}
  }

  it('gives each repository its own pull requests, matched ignoring case', () => {
    const inventory = decorateInventory(
      { repositories: [local], scannedPaths: [], scannedAt: '' },
      rules,
      new ImageLoader(home),
      () => null,
      [
        found('example', 'SHOP-web', 1),
        found('example', 'other', 2),
        found('example', 'shop-web', 3)
      ]
    )
    expect(inventory.repositories[0]!.pullRequests.map((pr) => pr.number)).toEqual([1, 3])
  })

  it('names and tags the pull requests by the rules of their repository', () => {
    const [inLibrary, remote] = decoratePullRequests(
      [found('example', 'shop-web', 1), found('example', 'api-web', 2)],
      [local],
      rules,
      new ImageLoader(home)
    )
    expect(inLibrary!.nameParts).toEqual([{ type: 'text', text: 'S Web' }])
    expect(inLibrary!.tags).toEqual(['frontend', 'example', 'wip'])
    // Not in the library: no branch, but the name and the org still feed the rules.
    expect(remote!.tags).toEqual(['frontend', 'example'])
  })
})
