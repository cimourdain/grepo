/**
 * What the Settings → Updates page and the app say about new releases, and how versions compare.
 *
 * @example
 * versionOfTag('grepo-v0.3.0') // '0.3.0'
 * isNewerVersion('0.3.0', '0.2.9') // true
 */

/** The answer of a check for a new release. */
export type UpdateCheck =
  | { status: 'up-to-date'; latestVersion: string }
  | AvailableUpdate
  | { status: 'error'; message: string }

/** A release newer than the app. */
export interface AvailableUpdate {
  status: 'available'
  latestVersion: string
  /** The release's page, to download it by hand. */
  releaseUrl: string
  /** Whether the app can replace itself with that release. */
  canInstall: boolean
}

/** The notes of one release, for the changelog of an update. */
export interface ReleaseNotes {
  version: string
  /** The release's page. */
  releaseUrl: string
  /** The release's notes (Markdown), empty when it has none. */
  notes: string
}

/**
 * The version a release's tag names (`grepo-v0.3.0`, `v0.3.0`), `null` when it names none.
 *
 * @param tag - the tag.
 */
export function versionOfTag(tag: string): string | null {
  return /(?:^|v)(\d+\.\d+\.\d+)$/.exec(tag)?.[1] ?? null
}

/**
 * Tells whether a version comes after another one.
 *
 * @param version - a `major.minor.patch` version.
 * @param than - the version it is compared with.
 */
export function isNewerVersion(version: string, than: string): boolean {
  const left = version.split('.').map((part) => parseInt(part, 10))
  const right = than.split('.').map((part) => parseInt(part, 10))
  const index = [0, 1, 2].find((position) => left[position] !== right[position])
  return index !== undefined && left[index]! > right[index]!
}
