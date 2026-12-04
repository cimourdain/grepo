/**
 * Applies the selected theme to the app: one `<style>` element holding its variables on `:root`,
 * which every component's styles read. The last CSS applied is kept in the window's storage, to
 * paint the first frame in the right theme before the main process has answered.
 *
 * @example
 * restoreLastTheme() // at startup, before mounting
 * await applySavedTheme() // once the app runs
 * applyTheme('nord-frost') // after the user picks one
 * applyTheme('custom:Mine', customThemes)
 */
import {
  customThemeNameOf,
  DEFAULT_COLOR_THEME,
  parseColorTheme,
  type ThemeSelection
} from '../../../shared/app-settings'
import type { IpcApi } from '../../../shared/ipc-contract'
import { includedThemes } from '../../../shared/themes/included-themes'
import { themeVariablesCss } from '../../../shared/themes/theme-css'
import type { ThemeDefinition } from '../../../shared/themes/theme-definition'

/** The id of the `<style>` element holding the theme. */
const THEME_STYLE_ELEMENT_ID = 'grepo-theme'

/** The storage key of the last CSS applied. */
const LAST_THEME_STORAGE_KEY = 'grepo-theme-css'

/**
 * Sets the CSS of the theme, and keeps it for the next start.
 *
 * @param css - the theme's CSS.
 */
function setThemeCss(css: string): void {
  let element = document.getElementById(THEME_STYLE_ELEMENT_ID)
  if (!element) {
    element = document.createElement('style')
    element.id = THEME_STYLE_ELEMENT_ID
    document.head.appendChild(element)
  }
  element.textContent = css
  try {
    localStorage.setItem(LAST_THEME_STORAGE_KEY, css)
  } catch {
    // Only the first frame of the next start depends on it.
  }
}

/**
 * Applies a theme; the default one when a custom theme isn't among those given.
 *
 * @param selection - the selected theme.
 * @param customThemes - the custom themes, needed for a custom selection.
 */
export function applyTheme(
  selection: ThemeSelection,
  customThemes: readonly ThemeDefinition[] = []
): void {
  const name = customThemeNameOf(selection)
  const theme =
    name === null
      ? includedThemes[parseColorTheme(selection) ?? DEFAULT_COLOR_THEME]
      : customThemes.find((custom) => custom.name === name)
  setThemeCss(themeVariablesCss(theme ?? includedThemes[DEFAULT_COLOR_THEME]))
}

/** Applies the last theme applied, or the default one on a first start. */
export function restoreLastTheme(): void {
  let css: string | null
  try {
    css = localStorage.getItem(LAST_THEME_STORAGE_KEY)
  } catch {
    css = null
  }
  setThemeCss(css ?? themeVariablesCss(includedThemes[DEFAULT_COLOR_THEME]))
}

/** Reads the saved theme and applies it; the one showing stays when it can't be read. */
export async function applySavedTheme(): Promise<void> {
  const api = (window as { api?: IpcApi }).api
  if (!api) return
  try {
    const { colorTheme } = await api.getSettings()
    const custom = customThemeNameOf(colorTheme) === null ? [] : await api.listCustomThemes()
    applyTheme(colorTheme, custom)
  } catch {
    // The theme showing stays.
  }
}
