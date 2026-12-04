/**
 * Tells apart the app as released (built by the CI), a local build (`make build-*`) and a
 * development run (`make run-dev`), by the name it shows and its icon's files. Their data folder
 * is the same.
 *
 * @example
 * appDisplayName('local') // 'Grepo - Local Build'
 * appIconName('local') // 'app-icon-local'
 */

/** Which app this is. */
export type AppFlavor = 'release' | 'local' | 'dev'

const SUFFIXES: Record<AppFlavor, string> = {
  release: '',
  local: ' - Local Build',
  dev: ' - DEV'
}

/**
 * @param flavor - which app this is.
 * @returns the name to show.
 */
export function appDisplayName(flavor: AppFlavor): string {
  return `Grepo${SUFFIXES[flavor]}`
}

/**
 * @param flavor - which app this is.
 * @returns the name of its icon's files in `resources/`, without their extension.
 */
export function appIconName(flavor: AppFlavor): string {
  return flavor === 'release' ? 'app-icon' : `app-icon-${flavor}`
}
