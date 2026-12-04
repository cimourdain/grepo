/**
 * Tests when the workflows build the packages: on pull requests (ci.yml), and after a merge only
 * for a release (release.yml).
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { describe, expect, it } from 'vitest'

/** The `if` of each job of a workflow whose name starts with `build-`. */
function buildConditions(name: string): string[] {
  const workflow = readFileSync(resolve('.github/workflows', name), 'utf8')
  return workflow
    .split(/\n(?= {2}[\w-]+:\n)/)
    .filter((job) => job.startsWith('  build-'))
    .map((job) => /\n {4}if: (.*)/.exec(job)?.[1] ?? '')
}

describe('the package builds', () => {
  it('run in CI on pull requests only, not on a push to main', () => {
    const conditions = buildConditions('ci.yml')
    expect(conditions).toHaveLength(3)
    for (const condition of conditions) {
      expect(condition).toContain("github.event_name == 'pull_request' &&")
    }
  })

  it('run after a merge only when it made a release', () => {
    const conditions = buildConditions('release.yml')
    expect(conditions).toHaveLength(3)
    for (const condition of conditions) expect(condition).toContain("release_created == 'true'")
  })
})
