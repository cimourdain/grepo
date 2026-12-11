/**
 * The application's settings, saved as `settings.json` in the local configuration folder, and
 * the pure helpers reading them.
 *
 * @example
 * expandPath('${HOME}', '/home/me') // '/home/me/code'
 * parseColorTheme('sepia') // null
 */

/** The included color themes, in display order (`./themes/included-themes.ts`). */
export const colorThemes = [
  'light',
  'catppuccin-latte',
  'catppuccin-frappe',
  'catppuccin-macchiato',
  'catppuccin-mocha',
  'gruvbox-dark',
  'gruvbox-light',
  'gruvbox-material-dark',
  'gruvbox-material-light',
  'nord-polar-night',
  'nord-snow-storm',
  'nord-frost',
  'nord-aurora',
  'tokyo-night',
  'tokyo-night-storm',
  'tokyo-night-light'
] as const

/** An included color theme. */
export type ColorTheme = (typeof colorThemes)[number]

/** The selected theme: an included one, or a custom one by its name (`custom:<name>`). */
export type ThemeSelection = ColorTheme | `custom:${string}`

const CUSTOM_THEME_PREFIX = 'custom:'

/** @param name - a custom theme's name. */
export function customThemeSelection(name: string): ThemeSelection {
  return `${CUSTOM_THEME_PREFIX}${name}`
}

/**
 * @param selection - the selected theme.
 * @returns the name of the custom theme it designates, `null` for an included one.
 */
export function customThemeNameOf(selection: ThemeSelection): string | null {
  return selection.startsWith(CUSTOM_THEME_PREFIX)
    ? selection.slice(CUSTOM_THEME_PREFIX.length)
    : null
}

/**
 * Reads a theme selection. Whether a custom theme of that name exists isn't checked.
 *
 * @param value - the value (untrusted).
 * @returns the selection, `null` when it isn't one.
 */
export function parseThemeSelection(value: unknown): ThemeSelection | null {
  if (typeof value === 'string' && value.startsWith(CUSTOM_THEME_PREFIX)) {
    return value.length > CUSTOM_THEME_PREFIX.length ? (value as ThemeSelection) : null
  }
  return parseColorTheme(value)
}

/** The settings the user edits, saved in the configuration folder. */
export interface AppSettings {
  colorTheme: ThemeSelection
  /** Where the local repositories are (one or several folders), scanned by the Refresh button. */
  localReposPaths: string[]
  /** How often new releases are looked for (hours); `null`: never. */
  updateCheckHours: number | null
}

/** How often new releases are looked for when never set (hours). */
export const DEFAULT_UPDATE_CHECK_HOURS = 12

/** The limits of that frequency (hours): a week at most, which a timer can still wait. */
export const UPDATE_CHECK_HOURS_RANGE = { min: 1, max: 168 } as const

/**
 * Checks a frequency of the release checks before it is saved.
 *
 * @param hours - the value (untrusted); `null` means never.
 * @returns what is wrong, empty when it is valid.
 */
export function validateUpdateCheckHours(hours: unknown): string {
  const { min, max } = UPDATE_CHECK_HOURS_RANGE
  const valid =
    hours === null || (Number.isInteger(hours) && Number(hours) >= min && Number(hours) <= max)
  return valid ? '' : `the frequency is a whole number of hours from ${min} to ${max}, or empty.`
}

/** What the settings page shows: the saved settings, and where the configuration lives. */
export interface AppSettingsView extends AppSettings {
  /** The local configuration folder in use. */
  configPath: string
  /** The folder the configuration lives in when the user didn't choose one. */
  defaultConfigPath: string
  /** What the local repositories paths are when never saved (one folder). */
  defaultLocalReposPath: string
  /** The local repositories paths with the home folder written out (what repositories start with). */
  expandedLocalReposPaths: string[]
}

/** The theme a first start shows. */
export const DEFAULT_COLOR_THEME: ColorTheme = 'catppuccin-mocha'

/**
 * Tells whether a value names an included theme.
 *
 * @param value - the value (untrusted).
 * @returns the theme, `null` when it isn't one.
 */
export function parseColorTheme(value: unknown): ColorTheme | null {
  return typeof value === 'string' && (colorThemes as readonly string[]).includes(value)
    ? (value as ColorTheme)
    : null
}

/**
 * Tells whether a path is absolute, on any system: POSIX (`/home/me`), Windows with a drive
 * (`C:\Sites\repo`, `C:/Sites/repo`) or a network share (`\\server\share`). The app runs on
 * Linux and Windows, so a path typed in either form is accepted whichever the system it runs on.
 *
 * @param path - the path, already expanded.
 * @example
 * isAbsolutePath('C:\\Sites\\repo') // true
 * isAbsolutePath('relative/dir') // false
 */
export function isAbsolutePath(path: string): boolean {
  return /^(?:\/|[A-Za-z]:[\\/]|\\\\)/.test(path)
}

/**
 * Expands a path typed by the user: `~`, `$HOME` and `${HOME}` stand for the home folder (`~` only
 * at the start, followed by a separator of either kind).
 *
 * @param path - the path as typed.
 * @param home - the home folder.
 * @returns the path with the home folder written out, trimmed.
 */
export function expandPath(path: string, home: string): string {
  const trimmed = path.trim()
  const expanded = trimmed
    .replace(/^~(?=$|[\\/])/, home)
    .replace(/\$\{HOME\}|\$HOME(?![\w])/g, home)
  return expanded
}

/**
 * Strips the local repositories path a path starts with, as the Repos page shows a repository's
 * location: `/home/me/code/team/api` under `/home/me/code` is `team/api`. With several base paths,
 * the longest one that contains the path is stripped; a path under none, or a base itself, is kept.
 * Both kinds of separator are understood.
 *
 * @param path - the repository's absolute path.
 * @param bases - the local repositories paths, with the home folder written out.
 * @example
 * stripBasePath('/home/me/code/team/api', ['/home/me/code']) // 'team/api'
 */
export function stripBasePath(path: string, bases: readonly string[]): string {
  let best = ''
  for (const base of bases) {
    const trimmed = base.replace(/[\\/]+$/, '')
    if (trimmed.length <= best.length || !path.startsWith(trimmed)) continue
    if (/[\\/]/.test(path.charAt(trimmed.length))) best = trimmed
  }
  return best === '' ? path : path.slice(best.length).replace(/^[\\/]+/, '')
}
