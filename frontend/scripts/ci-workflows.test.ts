/**
 * Tests when the workflows build the packages: never in ci.yml (pull requests, pushes to main),
 * and after a merge only for a release (release.yml), and the documentation link a release's notes
 * get.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { describe, expect, it } from 'vitest'

/** The `if` of each job of a workflow whose name starts with `build-`. */
function buildConditions(name: string): string[] {
  const workflow = readFileSync(resolve(__dirname, '../../.github/workflows', name), 'utf8')
  return workflow
    .split(/\n(?= {2}[\w-]+:\n)/)
    .filter((job) => job.startsWith('  build-'))
    .map((job) => /\n {4}if: (.*)/.exec(job)?.[1] ?? '')
}

describe('the package builds', () => {
  it('are not made by the CI checks, on a pull request or a push to main', () => {
    expect(buildConditions('ci.yml')).toHaveLength(0)
    expect(readFileSync(resolve(__dirname, '../../.github/workflows/ci.yml'), 'utf8')).not.toMatch(
      /task (run-)?build|upload-artifact/
    )
  })

  it('run after a merge only when it made a release', () => {
    const conditions = buildConditions('release.yml')
    expect(conditions).toHaveLength(3)
    for (const condition of conditions) expect(condition).toContain("release_created == 'true'")
  })
})

describe('the release notes', () => {
  const workflow = readFileSync(resolve(__dirname, '../../.github/workflows/release.yml'), 'utf8')

  it('link the documentation site, no page of it, which a reorganization would break', () => {
    expect(workflow).toContain('gh release edit "$TAG_NAME" --notes-file')
    expect(workflow).toContain('DOCS_URL: https://cimourdain.github.io/grepo/\n')
    expect(workflow).toContain('💡 See the [documentation](%s)')
    expect(workflow).not.toMatch(/guide\//)
    expect(workflow).not.toContain('## Documentation')
  })
})
