/**
 * Reads and writes the user's custom themes (`custom-themes.json` in the configuration folder).
 *
 * @example
 * const store = new CustomThemesStore(location)
 * store.create(theme) // { success: true }
 * store.list()
 */
import {
  includedThemeNames,
  parseCustomTheme,
  uniqueThemeName,
  validateThemeName
} from '../../shared/themes/custom-theme'
import type { ThemeDefinition } from '../../shared/themes/theme-definition'
import type { Outcome } from '../../shared/ipc-contract'
import type { ConfigLocation } from '../config/config-location'
import { readJsonFile, writeJsonFile } from '../config/json-file'

export class CustomThemesStore {
  /** @param location - where the configuration lives. */
  constructor(private readonly location: ConfigLocation) {}

  /** The saved themes, in the order they were added; what isn't a theme is skipped. */
  list(): ThemeDefinition[] {
    const raw = readJsonFile<unknown>(this.location.file('custom-themes.json'), [])
    if (!Array.isArray(raw)) return []
    return raw.map(parseCustomTheme).filter((theme): theme is ThemeDefinition => theme !== null)
  }

  /**
   * Adds a new theme.
   *
   * @param value - the theme (untrusted).
   * @returns a refusal when it isn't valid or its name is used.
   */
  create(value: unknown): Outcome {
    const theme = parseCustomTheme(value)
    if (!theme) return { success: false, message: 'This theme isn’t valid.' }
    const themes = this.list()
    const problem = validateThemeName(theme.name, this.takenNames(themes))
    if (problem !== '') return { success: false, message: problem }
    this.write([...themes, theme])
    return { success: true }
  }

  /**
   * Adds imported themes, none replacing another: a used name gets a number suffix.
   *
   * @param imported - checked themes.
   */
  addAll(imported: readonly ThemeDefinition[]): void {
    const themes = this.list()
    for (const theme of imported) {
      themes.push({ ...theme, name: uniqueThemeName(theme.name, this.takenNames(themes)) })
    }
    this.write(themes)
  }

  /** @param name - the theme to remove. */
  delete(name: string): void {
    this.write(this.list().filter((theme) => theme.name !== name))
  }

  /** @param themes - the custom themes. */
  private takenNames(themes: readonly ThemeDefinition[]): string[] {
    return [...includedThemeNames, ...themes.map((theme) => theme.name)]
  }

  /** @param themes - every custom theme. */
  private write(themes: readonly ThemeDefinition[]): void {
    writeJsonFile(this.location.file('custom-themes.json'), themes)
  }
}
