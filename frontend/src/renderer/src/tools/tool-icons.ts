/**
 * The custom tools' icons as images the page can show. The app resizes them and keeps them (an
 * address is downloaded once, a file read), and this module remembers the answers while the page
 * lives, so that the many buttons of a page ask the app once per icon.
 *
 * @example
 * const src = await toolIcon('https://example.com/zed.png') // a data URL, '' when unavailable
 */
import type { IpcApi } from '../../../shared/ipc-contract'

/** The answers, by icon. */
const known = new Map<string, Promise<string>>()

/**
 * Reads a tool's icon.
 *
 * @param icon - the address or the local path the user gave.
 * @returns a data URL, empty when it can't be shown (nothing is remembered then: it is asked again).
 */
export function toolIcon(icon: string): Promise<string> {
  const key = icon.trim()
  const api = (window as { api?: IpcApi }).api
  if (key === '' || !api) return Promise.resolve('')
  const remembered = known.get(key)
  if (remembered) return remembered
  const asked = api
    .loadToolIcon(key)
    .then((image) => image ?? '')
    .catch(() => '')
    .then((image) => {
      if (image === '') known.delete(key)
      return image
    })
  known.set(key, asked)
  return asked
}

/** Forgets what was read, when the tools changed (a file may have been replaced). */
export function forgetToolIcons(): void {
  known.clear()
}
