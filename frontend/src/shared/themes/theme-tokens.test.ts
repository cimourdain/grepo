/**
 * Tests for the theme's variables (`./theme-tokens.ts`): the list is exactly what
 * the renderer's styles read, so none is left unused or missing.
 */
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import { themeTokens } from './theme-tokens'

const renderer = join(__dirname, '../../renderer/src')

/** The renderer's styles, without the theme previews', which only illustrate them. */
const styles = readdirSync(renderer, { recursive: true, encoding: 'utf8' })
  .filter((file) => /\.(vue|css)$/.test(file))
  .filter((file) => !file.includes(join('settings', 'preview')))
  .map((file) => readFileSync(join(renderer, file), 'utf8'))
  .join('\n')

describe('the theme’s variables', () => {
  it('are exactly the colors the app’s styles read', () => {
    const read = new Set(Array.from(styles.matchAll(/var\((--color-[a-z0-9-]+)/g), (m) => m[1]!))

    expect([...read].sort()).toEqual([...themeTokens].sort())
  })
})
