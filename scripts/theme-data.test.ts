/**
 * The Rust app validates the custom themes it saves from `src/backend/data/themes.json`: the included
 * themes' names, the theme variables and the values a custom theme falls back on. This test keeps
 * that file in step with `src/shared/themes`; `UPDATE_THEME_DATA=1 pnpm test` rewrites it.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

import { colorThemes } from '../src/shared/app-settings'
import { includedThemes } from '../src/shared/themes/included-themes'
import { themeTokens } from '../src/shared/themes/theme-tokens'

const file = resolve(__dirname, '../src/backend/data/themes.json')

const current = {
  ids: [...colorThemes],
  names: Object.values(includedThemes).map((theme) => theme.name),
  tokens: [...themeTokens],
  fallbacks: {
    light: includedThemes.light.values,
    dark: includedThemes['catppuccin-mocha'].values
  }
}

describe('src/backend/data/themes.json', () => {
  it('matches the included themes', () => {
    if (process.env['UPDATE_THEME_DATA'])
      writeFileSync(file, `${JSON.stringify(current, null, 2)}\n`)
    expect(JSON.parse(readFileSync(file, 'utf8'))).toEqual(current)
  })
})
