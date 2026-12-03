/**
 * The `PATH` the app looks commands up in. On macOS, an app started from the Finder or the Dock
 * doesn't read the shell's profile: its `PATH` only holds the system folders, so VS Code's `code`
 * command (`/usr/local/bin`) or Homebrew's tools wouldn't be found.
 *
 * @example
 * process.env.PATH = guiPath(process.platform, process.env.PATH)
 */

/** Where macOS users' commands are usually installed. */
const MAC_COMMAND_FOLDERS = ['/usr/local/bin', '/opt/homebrew/bin']

/**
 * Completes a `PATH`, keeping its own folders first.
 *
 * @param platform - the system; only macOS changes the value.
 * @param path - the `PATH` the app was started with.
 */
export function guiPath(platform: NodeJS.Platform, path = ''): string {
  if (platform !== 'darwin') return path
  const folders = path.split(':').filter(Boolean)
  const missing = MAC_COMMAND_FOLDERS.filter((folder) => !folders.includes(folder))
  return [...folders, ...missing].join(':')
}
