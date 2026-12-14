/**
 * Tests when the workflows build the packages: in ci.yml for every branch but the release-please
 * ones, and after a merge only for a release (release.yml), and the documentation link a release's
 * notes get.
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
  it('run in CI on pull requests and warm-up runs, and on a push to main only for the merge of a release', () => {
    const conditions = buildConditions('ci.yml')
    expect(conditions).toHaveLength(3)
    for (const condition of conditions) {
      expect(condition).toContain("!startsWith(github.head_ref, 'release-please')")
      expect(condition).toContain("github.event_name != 'push'")
      expect(condition).toContain(
        "startsWith(github.event.head_commit.message, 'chore(main): release')"
      )
    }
  })

  it('do not bundle the AppImage on a pull request', () => {
    const workflow = readFileSync(resolve(__dirname, '../../.github/workflows/ci.yml'), 'utf8')
    const linux = workflow.slice(
      workflow.indexOf('  build-linux:'),
      workflow.indexOf('  build-win:')
    )
    expect(linux).toContain('task build-system-unpacked')
    expect(linux).toMatch(/Build the AppImage\n\s+if: github.event_name != 'pull_request'/)
  })

  it('are skipped for a pull request that changes none of their files', () => {
    const workflow = readFileSync(resolve(__dirname, '../../.github/workflows/ci.yml'), 'utf8')
    expect(buildConditions('ci.yml')).toHaveLength(3)
    for (const condition of buildConditions('ci.yml')) {
      expect(condition).toContain("needs.changes.outputs.app == 'true'")
    }
    expect(workflow).toContain('echo "app=true" >> "$GITHUB_OUTPUT"')
  })

  it('run after a merge only when it made a release', () => {
    const conditions = buildConditions('release.yml')
    expect(conditions).toHaveLength(3)
    for (const condition of conditions) expect(condition).toContain("release_created == 'true'")
  })

  it('are made for speed in CI (no link-time optimization, no type check)', () => {
    const workflow = readFileSync(resolve(__dirname, '../../.github/workflows/ci.yml'), 'utf8')
    const builds = workflow.match(/run: task build-.*/g) ?? []
    expect(builds).toHaveLength(4)
    for (const build of builds) {
      expect(build).toContain('FAST=true')
      expect(build).toContain('TYPECHECK=false')
    }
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

describe('the update manifests', () => {
  const workflow = readFileSync(resolve(__dirname, '../../.github/workflows/release.yml'), 'utf8')

  it('are attached to the release, latest.json last', () => {
    const yml = workflow.indexOf(
      'gh release upload "$TAG_NAME" dist/latest-linux.yml dist/latest.yml'
    )
    const json = workflow.indexOf('gh release upload "$TAG_NAME" dist/latest.json')
    expect(yml).toBeGreaterThan(-1)
    expect(json).toBeGreaterThan(yml)
  })
})
