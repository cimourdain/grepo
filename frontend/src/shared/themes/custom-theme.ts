/**
 * The user's custom themes (Settings → Theme): full themes like the included ones, known by their
 * name. Saved in `custom-themes.json` and, when asked, in a settings export. Their values end up in
 * the page's CSS, so only hex and `rgb()`/`rgba()` colors are accepted (what the color picker of the
 * form can show, too).
 *
 * @example
 * parseThemeSource(':root { --color-text: #fff; }', includedThemes.light)
 * uniqueThemeName('Mine', ['Mine']) // 'Mine (2)'
 */
import { includedThemes } from './included-themes'
import type { ThemeColorScheme, ThemeDefinition } from './theme-definition'
import { isThemeToken, themeTokens } from './theme-tokens'

/** The longest theme name. */
export const THEME_NAME_MAX_LENGTH = 40

/** The names of the included themes, which a custom theme can't take. */
export const includedThemeNames: readonly string[] = Object.values(includedThemes).map(
  (theme) => theme.name
)

const HEX_COLOR = /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i
const RGB_COLOR =
  /^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*(?:,\s*(0|1|0?\.\d+|1\.0+)\s*)?\)$/i

/**
 * Tells whether a value is a color a theme accepts.
 *
 * @param value - the value (untrusted).
 */
export function isThemeColor(value: unknown): value is string {
  if (typeof value !== 'string') return false
  if (HEX_COLOR.test(value)) return true
  const rgb = RGB_COLOR.exec(value)
  return !!rgb && rgb.slice(1, 4).every((channel) => Number(channel) <= 255)
}

/**
 * Splits a theme color into what a color picker shows and its opacity.
 *
 * @param value - an accepted color.
 * @returns `#rrggbb`, and the opacity as two hex digits (empty when opaque).
 */
function colorParts(value: string): { rgb: string; alpha: string } {
  const hex2 = (number: number): string => number.toString(16).padStart(2, '0')
  const rgb = RGB_COLOR.exec(value)
  if (rgb) {
    return {
      rgb: `#${rgb
        .slice(1, 4)
        .map((channel) => hex2(Number(channel)))
        .join('')}`,
      alpha: rgb[4] === undefined ? '' : hex2(Math.round(Number(rgb[4]) * 255))
    }
  }
  let digits = value.slice(1)
  if (digits.length < 6) digits = [...digits].map((digit) => digit + digit).join('')
  return { rgb: `#${digits.slice(0, 6).toLowerCase()}`, alpha: digits.slice(6) }
}

/**
 * @param value - an accepted color.
 * @returns the `#rrggbb` a color picker shows for it.
 */
export function pickerColor(value: string): string {
  return colorParts(value).rgb
}

/**
 * Changes a color to the one picked, keeping its opacity.
 *
 * @param previous - the color before.
 * @param picked - the picker's `#rrggbb`.
 */
export function withPickedColor(previous: string, picked: string): string {
  const { alpha } = colorParts(previous)
  if (alpha === '') return picked
  const rgb = RGB_COLOR.exec(previous)
  if (!rgb) return `${picked}${alpha}`
  const channels = [1, 3, 5].map((start) => Number.parseInt(picked.slice(start, start + 2), 16))
  return `rgba(${channels.join(', ')}, ${rgb[4]})`
}

/**
 * Checks a new theme's name.
 *
 * @param name - the name, trimmed.
 * @param taken - the names already used; letter case doesn't tell two apart.
 * @returns what is wrong, empty when it can be used.
 */
export function validateThemeName(name: string, taken: readonly string[]): string {
  if (name === '') return 'Give the theme a name.'
  if (name.length > THEME_NAME_MAX_LENGTH) {
    return `A theme’s name has ${THEME_NAME_MAX_LENGTH} characters at most.`
  }
  const lower = name.toLowerCase()
  return taken.some((other) => other.toLowerCase() === lower)
    ? `A theme named “${name}” already exists.`
    : ''
}

/**
 * Gives a name no theme has, with a number suffix when needed.
 *
 * @param name - the wanted name.
 * @param taken - the names already used.
 */
export function uniqueThemeName(name: string, taken: readonly string[]): string {
  const used = new Set(taken.map((other) => other.toLowerCase()))
  let candidate = name
  for (let number = 2; used.has(candidate.toLowerCase()); number++) {
    const suffix = ` (${number})`
    candidate = `${name.slice(0, THEME_NAME_MAX_LENGTH - suffix.length).trimEnd()}${suffix}`
  }
  return candidate
}

/**
 * Reads a theme from a file or from the page. A variable it doesn't set (one added after the theme
 * was made) takes the value of the included theme of its color scheme; unknown ones are dropped.
 *
 * @param value - the value (untrusted).
 * @returns the theme, `null` when its name, color scheme or one of its colors isn't valid.
 */
export function parseCustomTheme(value: unknown): ThemeDefinition | null {
  if (typeof value !== 'object' || value === null) return null
  const raw = value as Record<string, unknown>
  const name = typeof raw.name === 'string' ? raw.name.trim() : ''
  if (validateThemeName(name, []) !== '') return null
  const colorScheme = raw.colorScheme
  if (colorScheme !== 'light' && colorScheme !== 'dark') return null
  if (typeof raw.values !== 'object' || raw.values === null) return null
  const given = raw.values as Record<string, unknown>
  const fallback = includedThemes[colorScheme === 'light' ? 'light' : 'catppuccin-mocha'].values
  const values: Record<string, string> = {}
  for (const token of themeTokens) {
    const color = given[token] ?? fallback[token]
    if (!isThemeColor(color)) return null
    values[token] = color
  }
  return { name, colorScheme, values }
}

/** What reading a theme's CSS gives. */
export type ParsedThemeSource =
  | { success: true; colorScheme: ThemeColorScheme; values: Record<string, string> }
  | { success: false; message: string }

/**
 * Reads the CSS written in the advanced mode of the form: `--color-…: value;` declarations and
 * `color-scheme`, with or without `:root { }` around them, and comments.
 *
 * @param source - the CSS.
 * @param base - what gives the variables the CSS doesn't set.
 */
export function parseThemeSource(
  source: string,
  base: Pick<ThemeDefinition, 'colorScheme' | 'values'>
): ParsedThemeSource {
  const fail = (message: string): ParsedThemeSource => ({ success: false, message })
  let body = source.replace(/\/\*[\s\S]*?\*\//g, ' ').trim()
  const rule = /^:root\s*\{([^{}]*)\}$/.exec(body)
  if (rule) body = rule[1]!
  else if (/[{}]/.test(body)) return fail('Only one :root { … } rule is accepted.')
  let colorScheme = base.colorScheme
  const values: Record<string, string> = { ...base.values }
  for (const declaration of body.split(';')) {
    const text = declaration.trim()
    if (text === '') continue
    const colon = text.indexOf(':')
    if (colon < 0) return fail(`“${text}” is not a “name: value;” declaration.`)
    const name = text.slice(0, colon).trim()
    const value = text.slice(colon + 1).trim()
    if (name === 'color-scheme') {
      if (value !== 'light' && value !== 'dark') return fail('color-scheme is light or dark.')
      colorScheme = value
    } else if (!isThemeToken(name)) {
      return fail(`“${name}” is not a theme variable.`)
    } else if (!isThemeColor(value)) {
      return fail(`${name}: “${value}” is not a hex, rgb() or rgba() color.`)
    } else {
      values[name] = value
    }
  }
  return { success: true, colorScheme, values }
}
