/**
 * Which app is running: a development run (not packaged, with the renderer served by
 * electron-vite's dev server, `make run-dev`), a local build or a release.
 *
 * @example
 * appDisplayName(appFlavor())
 */
import { app } from 'electron'

import type { AppFlavor } from '../../shared/app-identity'

/** This run's flavor. */
export function appFlavor(): AppFlavor {
  if (!app.isPackaged && process.env['ELECTRON_RENDERER_URL']) return 'dev'
  return __LOCAL_BUILD__ ? 'local' : 'release'
}
