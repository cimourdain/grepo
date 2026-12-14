// Writes `dist/latest-linux.yml` and `dist/latest.yml`, the update manifests of the Linux and the
// Windows packages (the electron-builder format: the version, the file with its SHA-512 in base64
// and its size, the release date). They are made from the AppImage and the installer of the
// release, downloaded into `dist/`.
//
// Usage: node frontend/scripts/update-yml.mjs <tag> <release-date>
//   (from the repository's root, after downloading the release's AppImage and installer into `dist/`)
import { createHash } from 'node:crypto'
import { readFileSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

/** The manifest of each system, and the package it describes (`%` is the version). */
export const manifests = [
  { manifest: 'latest-linux.yml', file: 'Grepo-%.AppImage' },
  { manifest: 'latest.yml', file: 'Grepo-Setup-%.exe' }
]

/**
 * Builds the text of a manifest.
 *
 * @param {object} release
 * @param {string} release.version - the release's version (`1.2.3`).
 * @param {string} release.file - the package's file name.
 * @param {string} release.sha512 - the package's SHA-512, in base64.
 * @param {number} release.size - the package's size, in bytes.
 * @param {string} release.date - the release's publication date (ISO 8601).
 * @returns the YAML text.
 */
export function buildYml({ version, file, sha512, size, date }) {
  return [
    `version: ${version}`,
    'files:',
    `  - url: ${file}`,
    `    sha512: ${sha512}`,
    `    size: ${size}`,
    `path: ${file}`,
    `sha512: ${sha512}`,
    `releaseDate: '${new Date(date).toISOString()}'`,
    ''
  ].join('\n')
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const [tag, date] = process.argv.slice(2)
  const version = /(\d+\.\d+\.\d+)$/.exec(tag ?? '')?.[1]
  if (!version || !date || Number.isNaN(new Date(date).getTime())) {
    console.error('Usage: node frontend/scripts/update-yml.mjs <tag> <release-date>')
    process.exit(1)
  }
  const dist = 'dist'
  for (const { manifest, file: pattern } of manifests) {
    const file = pattern.replace('%', version)
    const sha512 = createHash('sha512')
      .update(readFileSync(join(dist, file)))
      .digest('base64')
    const size = statSync(join(dist, file)).size
    writeFileSync(join(dist, manifest), buildYml({ version, file, sha512, size, date }))
    console.log(`${manifest}: ${file}`)
  }
}
