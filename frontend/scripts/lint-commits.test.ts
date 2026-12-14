import { describe, expect, it } from 'vitest'

import { commitlintArgs, packages } from './lint-commits.mjs'

describe('the commit message check', () => {
  it('checks the commits after the base, with the configuration it is given', () => {
    expect(commitlintArgs('/t/c.cjs', '/repo', 'origin/main')).toEqual([
      '--config',
      '/t/c.cjs',
      '--cwd',
      '/repo',
      '--from',
      'origin/main',
      '--to',
      'HEAD',
      '--verbose'
    ])
  })

  it('uses the major version of commitlint the CI uses', () => {
    expect(packages).toEqual(['@commitlint/cli@19', '@commitlint/config-conventional@19'])
  })
})
