// Copies the packages Tauri built into `dist/`, under the names the releases and the install
// scripts of the documentation use:
//
// - linux: `Grepo-<version>.AppImage`
// - win:   `Grepo-Setup-<version>.exe` (the installer) and `Grepo-<version>-portable.exe`
// - mac:   `Grepo-<version>-arm64.dmg` and `Grepo-<version>-x64.dmg`
//
// When the build was signed for the in-app update (`task build-* UPDATER=true`), it also copies what
// the updater downloads, with its signature (`<name>.sig`): the AppImage, the installer, and on
// macOS `Grepo-<version>-<arch>.app.tar.gz`. `update-manifest.mjs` then describes them.
//
// Usage: node frontend/scripts/collect-artifacts.mjs <linux|win|mac>   (from any folder)
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const version = JSON.parse(readFileSync(resolve(here, '../package.json'), 'utf8')).version
const target = resolve(here, '../../backend/target')
const out = resolve(here, '../../dist')

/** The only file of a folder with an extension. */
function find(folder, extension) {
  const found = existsSync(folder)
    ? readdirSync(folder).filter((name) => name.endsWith(extension))
    : []
  if (found.length !== 1) {
    throw new Error(`Expected one ${extension} file in ${folder}, found ${found.length}.`)
  }
  return join(folder, found[0])
}

/** @param {string} from @param {string} name */
function keep(from, name) {
  mkdirSync(out, { recursive: true })
  copyFileSync(from, join(out, name))
  // The signature the updater checks, present when the build was signed.
  if (existsSync(`${from}.sig`)) copyFileSync(`${from}.sig`, join(out, `${name}.sig`))
  console.log(`${name} <- ${from}`)
}

const platform = process.argv[2]
if (platform === 'linux') {
  keep(
    find(join(target, 'release', 'bundle', 'appimage'), '.AppImage'),
    `Grepo-${version}.AppImage`
  )
} else if (platform === 'win') {
  keep(find(join(target, 'release', 'bundle', 'nsis'), '.exe'), `Grepo-Setup-${version}.exe`)
  keep(join(target, 'release', 'grepo.exe'), `Grepo-${version}-portable.exe`)
} else if (platform === 'mac') {
  // Both processors by default; `task build-mac MAC_TARGETS=aarch64-apple-darwin` builds one.
  let found = 0
  for (const [triple, arch] of [
    ['aarch64-apple-darwin', 'arm64'],
    ['x86_64-apple-darwin', 'x64']
  ]) {
    const folder = join(target, triple, 'release', 'bundle', 'dmg')
    if (!existsSync(folder)) continue
    keep(find(folder, '.dmg'), `Grepo-${version}-${arch}.dmg`)
    const macos = join(target, triple, 'release', 'bundle', 'macos')
    if (existsSync(macos) && readdirSync(macos).some((name) => name.endsWith('.app.tar.gz'))) {
      keep(find(macos, '.app.tar.gz'), `Grepo-${version}-${arch}.app.tar.gz`)
    }
    found += 1
  }
  if (found === 0) throw new Error(`No disk image found in ${target}.`)
} else {
  console.error('Usage: node frontend/scripts/collect-artifacts.mjs <linux|win|mac>')
  process.exit(1)
}
