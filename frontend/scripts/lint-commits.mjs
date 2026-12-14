// Checks the commits of the current branch with the rules of the CI's "Conventional Commits"
// workflow (`.github/commitlint.config.cjs`, i.e. `@commitlint/config-conventional`), so that a
// message is known to pass before it is pushed. commitlint is installed in a temporary folder:
// the repository holds no tool at its root.
//
// Usage: node frontend/scripts/lint-commits.mjs [base]
//   (from the repository's root; `base` is the branch the commits are compared with, `origin/main`
//   by default: the commits checked are those after it). Needs network access the first time.
import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

/** The commitlint packages, with the major version the CI's action uses. */
export const packages = ['@commitlint/cli@19', '@commitlint/config-conventional@19']

/**
 * The arguments of commitlint checking the commits after a base.
 *
 * @param {string} config - the configuration file's path.
 * @param {string} cwd - the repository's root.
 * @param {string} base - what the commits are compared with.
 * @returns the arguments.
 */
export function commitlintArgs(config, cwd, base) {
  return ['--config', config, '--cwd', cwd, '--from', base, '--to', 'HEAD', '--verbose']
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const base = process.argv[2] ?? 'origin/main'
  const tool = mkdtempSync(join(tmpdir(), 'commitlint-'))
  const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm'
  const run = (command, args) => spawnSync(command, args, { stdio: 'inherit', shell: false })
  try {
    writeFileSync(
      join(tool, 'commitlint.config.cjs'),
      "module.exports = { extends: ['@commitlint/config-conventional'] }\n"
    )
    const install = run(npm, ['--prefix', tool, 'install', '--silent', ...packages])
    if (install.status !== 0) process.exit(install.status ?? 1)
    const bin = join(
      tool,
      'node_modules',
      '.bin',
      process.platform === 'win32' ? 'commitlint.cmd' : 'commitlint'
    )
    const result = run(
      bin,
      commitlintArgs(join(tool, 'commitlint.config.cjs'), process.cwd(), base)
    )
    process.exitCode = result.status ?? 1
  } finally {
    rmSync(tool, { recursive: true, force: true })
  }
}
