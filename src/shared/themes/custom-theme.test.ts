import { describe, expect, it } from 'vitest'

import {
  isThemeColor,
  parseCustomTheme,
  parseThemeSource,
  pickerColor,
  uniqueThemeName,
  validateThemeName,
  withPickedColor
} from './custom-theme'
import { includedThemes } from './included-themes'
import { themeSourceOf } from './theme-css'

const light = includedThemes.light

describe('custom themes', () => {
  it('accepts hex and rgb colors only', () => {
    for (const color of ['#fff', '#a1b2c3', '#a1b2c3d4', 'rgb(1, 2, 3)', 'rgba(1, 2, 3, 0.5)']) {
      expect(isThemeColor(color), color).toBe(true)
    }
    for (const color of ['red', '#12', 'rgb(300, 0, 0)', 'url(x)', '#fff; } body {']) {
      expect(isThemeColor(color), color).toBe(false)
    }
  })

  it('keeps a color’s opacity when another is picked', () => {
    expect(pickerColor('rgba(255, 0, 16, 0.5)')).toBe('#ff0010')
    expect(pickerColor('#ABC')).toBe('#aabbcc')
    expect(withPickedColor('rgba(1, 2, 3, 0.18)', '#ff0000')).toBe('rgba(255, 0, 0, 0.18)')
    expect(withPickedColor('#11223344', '#ff0000')).toBe('#ff000044')
    expect(withPickedColor('#112233', '#ff0000')).toBe('#ff0000')
  })

  it('refuses a used name and finds a free one for imports', () => {
    expect(validateThemeName('light', ['Light'])).toContain('already exists')
    expect(validateThemeName('', [])).not.toBe('')
    expect(uniqueThemeName('Mine', [])).toBe('Mine')
    expect(uniqueThemeName('Mine', ['mine', 'Mine (2)'])).toBe('Mine (3)')
    const long = 'x'.repeat(40)
    expect(uniqueThemeName(long, [long])).toBe(`${'x'.repeat(36)} (2)`)
  })

  it('reads back the CSS it writes, and fills what the CSS leaves out', () => {
    expect(parseThemeSource(themeSourceOf(light), includedThemes['nord-frost'])).toEqual({
      success: true,
      colorScheme: 'light',
      values: light.values
    })
    const partial = parseThemeSource('--color-text: #000', light)
    expect(partial.success && partial.values['--color-text']).toBe('#000')
    expect(partial.success && partial.values['--color-accent']).toBe(light.values['--color-accent'])
  })

  it.each([
    ['--color-nope: #000;', 'not a theme variable'],
    ['--color-text: red;', 'not a hex'],
    ['color-scheme: blue;', 'light or dark'],
    ['body { --color-text: #000; }', ':root'],
    ['--color-text', 'declaration']
  ])('says what is wrong in %s', (source, message) => {
    const parsed = parseThemeSource(source, light)
    expect(parsed.success ? '' : parsed.message).toContain(message)
  })

  it('reads a saved theme, completing missing variables and dropping unknown ones', () => {
    const theme = parseCustomTheme({
      name: ' Mine ',
      colorScheme: 'light',
      values: { '--color-text': '#000', '--other': 'x' }
    })
    expect(theme?.name).toBe('Mine')
    expect(theme?.values).toEqual({ ...light.values, '--color-text': '#000' })
    expect(parseCustomTheme({ name: 'x', colorScheme: 'sepia', values: {} })).toBeNull()
  })
})
