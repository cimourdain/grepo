import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { branchOfHead, readCurrentBranch } from './git-head'

let home: string

beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), 'grepo-head-'))
})
afterEach(() => rmSync(home, { recursive: true, force: true }))

describe('branchOfHead', () => {
  it('reads a branch, slashes included, and nothing for a detached HEAD', () => {
    expect(branchOfHead('ref: refs/heads/feature/login\n')).toBe('feature/login')
    expect(branchOfHead('3f786850e387550fdab836ed7e6dc881de23001b\n')).toBeNull()
    expect(branchOfHead('')).toBeNull()
  })
})

describe('readCurrentBranch', () => {
  it('reads the HEAD of a repository, of a worktree, and gives null when unreadable', () => {
    mkdirSync(join(home, 'repo', '.git'), { recursive: true })
    writeFileSync(join(home, 'repo', '.git', 'HEAD'), 'ref: refs/heads/main\n')
    expect(readCurrentBranch(join(home, 'repo'))).toBe('main')

    mkdirSync(join(home, 'gitdirs', 'wt'), { recursive: true })
    writeFileSync(join(home, 'gitdirs', 'wt', 'HEAD'), 'ref: refs/heads/fix\n')
    mkdirSync(join(home, 'wt'))
    writeFileSync(join(home, 'wt', '.git'), `gitdir: ${join(home, 'gitdirs', 'wt')}\n`)
    expect(readCurrentBranch(join(home, 'wt'))).toBe('fix')

    expect(readCurrentBranch(join(home, 'missing'))).toBeNull()
  })
})
