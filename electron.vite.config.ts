// Build configuration for the Electron main, preload, and renderer bundles.
// electron-vite reads this file to produce three separate Vite builds (one
// per Electron process type) and to drive `electron-vite dev`/`build`.
import vue from '@vitejs/plugin-vue'
import { defineConfig, externalizeDepsPlugin } from 'electron-vite'
import { readFileSync } from 'fs'
import { resolve } from 'path'

// The app's version, shown by the Settings footer.
const appVersion = (
  JSON.parse(readFileSync(resolve('package.json'), 'utf8')) as { version: string }
).version

// A local build is marked as such (see `src/shared/app-identity.ts`). The Makefile sets the
// variable; the CI runs the pnpm scripts without it, so what it builds is a release.
const flags = { __LOCAL_BUILD__: JSON.stringify(process.env['GREPO_BUILD'] === 'local') }

export default defineConfig({
  main: {
    define: flags,
    plugins: [externalizeDepsPlugin()]
  },
  preload: {
    // Not externalized: a sandboxed preload script cannot `require()` node_modules packages,
    // so its dependencies are bundled into its single output file.
    plugins: []
  },
  renderer: {
    define: { ...flags, __APP_VERSION__: JSON.stringify(appVersion) },
    resolve: {
      alias: {
        '@renderer': resolve('src/renderer/src')
      }
    },
    plugins: [vue()]
  }
})
