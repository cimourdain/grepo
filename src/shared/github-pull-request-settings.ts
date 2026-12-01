/**
 * The settings of Settings → Github → Pull Request: the search query the background fetch uses,
 * and how often it runs by itself, with what the settings page shows of the last fetch.
 *
 * @example
 * parsePullRequestSettings({ refreshMinutes: '15' }) // { query: DEFAULT…, refreshMinutes: 15 }
 * validatePullRequestSettings({ query: '', refreshMinutes: null }) // 'Type a search query.'
 */
import { DEFAULT_PULL_REQUESTS_QUERY, parseQuery } from './github-pull-requests'

/** The limits of the automatic refresh frequency (minutes). */
export const REFRESH_MINUTES_RANGE = { min: 1, max: 1440 } as const

/** What the user sets. */
export interface PullRequestSettings {
  /** The search the background fetch runs. */
  query: string
  /** How often it runs by itself (minutes); `null`: never. */
  refreshMinutes: number | null
}

/** What a first start has: the default query, no automatic refresh. */
export const DEFAULT_PULL_REQUEST_SETTINGS: Readonly<PullRequestSettings> = {
  query: DEFAULT_PULL_REQUESTS_QUERY,
  refreshMinutes: null
}

/** What the settings page shows of the background fetch. */
export interface PullRequestRefreshStatus {
  /** When the saved pull requests were fetched (ISO 8601); empty before the first fetch. */
  lastRefreshedAt: string
  /** How many pull requests that fetch found. */
  total: number
  /** Why the last fetch failed; empty when it didn't. */
  error: string
  /** Whether a fetch is running now. */
  running: boolean
}

/** The settings and the status, as the page reads them. */
export interface PullRequestSettingsView {
  settings: PullRequestSettings
  status: PullRequestRefreshStatus
}

/**
 * Reads a frequency: a whole number of minutes in the range; empty or anything else is none.
 *
 * @param value - the value (untrusted; the page may send the text typed).
 */
function parseMinutes(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null
  const number = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(number) ? Math.round(number) : null
}

/**
 * Normalizes settings read from a file or sent by the page.
 *
 * @param value - the value (untrusted).
 */
export function parsePullRequestSettings(value: unknown): PullRequestSettings {
  const raw = (typeof value === 'object' && value !== null ? value : {}) as Record<string, unknown>
  return {
    query: parseQuery(raw.query) ?? DEFAULT_PULL_REQUEST_SETTINGS.query,
    refreshMinutes: parseMinutes(raw.refreshMinutes)
  }
}

/**
 * Checks settings before they are saved.
 *
 * @param settings - the settings as typed.
 * @returns what is wrong, empty when they are valid.
 */
export function validatePullRequestSettings(settings: {
  query: string
  refreshMinutes: number | null | ''
}): string {
  if (parseQuery(settings.query) === null) return 'Type a search query (500 characters at most).'
  const minutes = parseMinutes(settings.refreshMinutes)
  if (
    minutes !== null &&
    (minutes < REFRESH_MINUTES_RANGE.min || minutes > REFRESH_MINUTES_RANGE.max)
  ) {
    return `The frequency is between ${REFRESH_MINUTES_RANGE.min} and ${REFRESH_MINUTES_RANGE.max} minutes, or empty for none.`
  }
  return ''
}
