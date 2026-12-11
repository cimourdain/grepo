// Writes `dist/latest.json`, the file the app's updater reads (the endpoint of
// `backend/tauri.conf.json`) to find the newest release and the signed package of each system.
// It lists the signatures (`*.sig`) that `collect-artifacts.mjs` made and the release attached.
//
// Usage: node frontend/scripts/update-manifest.mjs <tag> <owner/repo> [notes-file]
//   (from the repository's root, after downloading the release's `*.sig` files into `dist/`)
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

/** The package each system's updater downloads, by the name of its signature file. */
const platforms = [
  { key: 'linux-x86_64', pattern: /^Grepo-\d+\.\d+\.\d+\.AppImage\.sig$/ },
  { key: 'windows-x86_64', pattern: /^Grepo-Setup-\d+\.\d+\.\d+\.exe\.sig$/ },
  { key: 'darwin-aarch64', pattern: /^Grepo-\d+\.\d+\.\d+-arm64\.app\.tar\.gz\.sig$/ },
  { key: 'darwin-x86_64', pattern: /^Grepo-\d+\.\d+\.\d+-x64\.app\.tar\.gz\.sig$/ }
]

/**
 * Builds the manifest.
 *
 * @param {object} release
 * @param {string} release.version - the release's version (`1.2.3`).
 * @param {string} release.tag - the release's tag.
 * @param {string} release.repository - `owner/repo`.
 * @param {string} release.notes - the release notes.
 * @param {string} release.date - the publication date (ISO 8601).
 * @param {Record<string, string>} release.signatures - each signature file's name and content.
 * @returns the manifest of the updater.
 */
export function buildManifest({ version, tag, repository, notes, date, signatures }) {
  const found = {}
  for (const { key, pattern } of platforms) {
    const file = Object.keys(signatures).find((name) => pattern.test(name))
    if (!file) continue
    const asset = file.slice(0, -'.sig'.length)
    found[key] = {
      signature: signatures[file].trim(),
      url: `https://github.com/${repository}/releases/download/${encodeURIComponent(tag)}/${encodeURIComponent(asset)}`
    }
  }
  if (Object.keys(found).length === 0) {
    throw new Error('No signature found: were the packages built with UPDATER=true?')
  }
  return { version, notes, pub_date: date, platforms: found }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const [tag, repository, notesFile] = process.argv.slice(2)
  if (!tag || !repository) {
    console.error(
      'Usage: node frontend/scripts/update-manifest.mjs <tag> <owner/repo> [notes-file]'
    )
    process.exit(1)
  }
  const dist = 'dist'
  const signatures = Object.fromEntries(
    readdirSync(dist)
      .filter((name) => name.endsWith('.sig'))
      .map((name) => [name, readFileSync(join(dist, name), 'utf8')])
  )
  const version = /(\d+\.\d+\.\d+)$/.exec(tag)?.[1]
  if (!version) throw new Error(`The tag ${tag} names no version.`)
  const manifest = buildManifest({
    version,
    tag,
    repository,
    notes: notesFile ? readFileSync(notesFile, 'utf8') : '',
    date: new Date().toISOString(),
    signatures
  })
  writeFileSync(join(dist, 'latest.json'), `${JSON.stringify(manifest, null, 2)}\n`)
  console.log(`latest.json: ${version}, ${Object.keys(manifest.platforms).join(', ')}`)
}
