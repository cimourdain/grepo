/**
 * Reads the branch a repository has checked out, from its `.git/HEAD` file (no git process).
 * A worktree or submodule has a `.git` file pointing to its git folder; it is followed.
 *
 * @example
 * branchOfHead('ref: refs/heads/feature/login\n') // 'feature/login'
 * branchOfHead('3f786850e387550fdab836ed7e6dc881de23001b\n') // null (detached HEAD)
 */
import { readFileSync } from 'node:fs'
import { isAbsolute, join, resolve } from 'node:path'

/**
 * Finds the branch in the text of a `HEAD` file.
 *
 * @param head - the file's text.
 * @returns the branch name, `null` for a detached HEAD or anything else.
 */
export function branchOfHead(head: string): string | null {
  const match = /^ref:\s*refs\/heads\/(.+?)\s*$/.exec(head.trim())
  return match ? match[1]! : null
}

/**
 * Reads a repository's current branch.
 *
 * @param path - the repository's absolute path.
 * @returns the branch, `null` when HEAD is detached or can't be read.
 */
export function readCurrentBranch(path: string): string | null {
  try {
    let gitDir = join(path, '.git')
    try {
      const pointer = /^gitdir:\s*(.+?)\s*$/m.exec(readFileSync(gitDir, 'utf8'))
      if (pointer) gitDir = isAbsolute(pointer[1]!) ? pointer[1]! : resolve(path, pointer[1]!)
    } catch {
      // `.git` is a folder (EISDIR): the usual case.
    }
    return branchOfHead(readFileSync(join(gitDir, 'HEAD'), 'utf8'))
  } catch {
    return null
  }
}
