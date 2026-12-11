// Starts what `task build-<system>` built, detached from the terminal, on any system: closing the
// terminal leaves the app running.
//
// - linux: `dist/Grepo-<version>.AppImage`
// - win:   `dist/Grepo-<version>-portable.exe`
// - mac:   the local build's `.app` for this Mac's processor, opened with `open`
//
// Usage: node frontend/scripts/run-build.mjs <linux|win|mac>   (from any folder)
import { spawn } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const version = JSON.parse(readFileSync(resolve(here, '../package.json'), 'utf8')).version
const dist = resolve(here, '../../dist')
const platform = process.argv[2]

/** @type {[string, string[]] | undefined} */
let command
let file = ''
if (platform === 'linux') {
  file = resolve(dist, `Grepo-${version}.AppImage`)
  command = [file, []]
} else if (platform === 'win') {
  file = resolve(dist, `Grepo-${version}-portable.exe`)
  command = [file, []]
} else if (platform === 'mac') {
  const triple = process.arch === 'arm64' ? 'aarch64-apple-darwin' : 'x86_64-apple-darwin'
  file = resolve(
    here,
    '../../backend/target',
    triple,
    'release/bundle/macos/Grepo - Local Build.app'
  )
  command = ['open', [file]]
} else {
  console.error('Usage: node frontend/scripts/run-build.mjs <linux|win|mac>')
  process.exit(1)
}

if (!existsSync(file)) {
  console.error(`${file} doesn't exist: build it first with \`task build-${platform}\`.`)
  process.exit(1)
}
spawn(command[0], command[1], { detached: true, stdio: 'ignore' }).unref()
console.log(`Grepo started from ${file}: this terminal can be closed.`)
