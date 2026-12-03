import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/** The `package.json` of a package as hoisted at the root, which is what gets packaged. */
function manifestOf(name: string): { version: string; dependencies: Record<string, string> } {
  return JSON.parse(readFileSync(`node_modules/${name}/package.json`, 'utf8'))
}

describe('the packaged dependencies of electron-updater', () => {
  // electron-builder depends on another version of it: without our own dependency on the right
  // one, that other version is packaged and every update fails.
  it('include the builder-util-runtime version it asks for', () => {
    expect(manifestOf('builder-util-runtime').version).toBe(
      manifestOf('electron-updater').dependencies['builder-util-runtime']
    )
  })
})
