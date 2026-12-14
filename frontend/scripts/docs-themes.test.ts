// @vitest-environment node
/**
 * Tests that the Settings → Theme features page documents the themes the app has: a collapsible block with its
 * illustration per included theme, and every variable a custom theme can set.
 */
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { describe, expect, it } from 'vitest'

import { includedThemeChoices } from '../src/shared/themes/included-themes'
import { themeTokenGroups } from '../src/shared/themes/theme-tokens'

const page = readFileSync(resolve(__dirname, '../../docs/en/guide/features/settings/theme.md'), 'utf8')

describe('the themes documentation', () => {
  it.each(includedThemeChoices)('shows $name in a block of its own', ({ key, name }) => {
    const block = page.split(`::: details ${name}\n`)[1]?.split('\n:::')[0]
    expect(block).toContain(`(../../images/theme-${key}.png)`)
    expect(existsSync(resolve(__dirname, '../../docs/en/guide/images', `theme-${key}.png`))).toBe(
      true
    )
  })

  it('lists every variable with what it colors, as the form does', () => {
    // The tables' columns are padded by the formatter.
    const text = page.replace(/ +/g, ' ')
    for (const { label, tokens } of themeTokenGroups) {
      expect(text).toContain(`**${label}**:`)
      for (const [token, description] of Object.entries(tokens)) {
        expect(text).toContain(`| \`${token}\` | ${description} |`)
      }
    }
  })
})
