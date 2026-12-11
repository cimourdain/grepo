/**
 * Vitest configuration, kept apart from `vite.config.mts` so the runner can compile Vue SFCs and
 * resolve the `@renderer` alias. Renderer tests run under `happy-dom`; shared and script tests
 * run under `node`. The Rust side is tested by `cargo test` (`task tests` runs both).
 */
import vue from '@vitejs/plugin-vue'
import { readFileSync } from 'fs'
import { resolve } from 'path'
import { defineConfig } from 'vitest/config'

const appVersion = (
  JSON.parse(readFileSync(resolve('package.json'), 'utf8')) as { version: string }
).version

export default defineConfig({
  plugins: [vue()],
  define: { __APP_VERSION__: JSON.stringify(appVersion) },
  resolve: {
    alias: {
      '@renderer': resolve('src/renderer/src')
    }
  },
  test: {
    setupFiles: ['./scripts/test-build-flags.ts'],
    environment: 'happy-dom',
    environmentMatchGlobs: [
      ['src/shared/**', 'node'],
      ['scripts/**', 'node']
    ]
  }
})
