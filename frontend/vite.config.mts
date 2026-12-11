// Build configuration of the page (the Vue app) Tauri shows: `vite` serves it for `tauri dev`
// (`pnpm dev`), `vite build` bundles it into `out/renderer`, which the Rust app embeds.
import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vite'
import { readFileSync } from 'fs'
import { resolve } from 'path'

// The app's version, shown by the Settings footer.
const appVersion = (
  JSON.parse(readFileSync(resolve('package.json'), 'utf8')) as { version: string }
).version

// A local build is marked as such (see `frontend/src/shared/app-identity.ts`). The root Taskfile sets
// the variable (`BUILD_FLAVOR=local`); the CI asks for `release`, so what it builds is a release.
const flags = { __LOCAL_BUILD__: JSON.stringify(process.env['GREPO_BUILD'] === 'local') }

export default defineConfig({
  root: resolve('src/renderer'),
  // Relative addresses: the page is loaded from Tauri's own protocol.
  base: './',
  clearScreen: false,
  // The app's icons are in `resources/`, at the root of the repository, outside this package.
  server: { port: 5173, strictPort: true, fs: { allow: [resolve('..')] } },
  build: { outDir: resolve('out/renderer'), emptyOutDir: true, target: 'esnext' },
  define: { ...flags, __APP_VERSION__: JSON.stringify(appVersion) },
  resolve: { alias: { '@renderer': resolve('frontend/src/renderer/src') } },
  plugins: [vue()]
})
