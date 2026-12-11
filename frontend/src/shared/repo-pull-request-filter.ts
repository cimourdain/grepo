/**
 * The pull request count filter of the Repos page's Filter menu: a minimum and a maximum number of
 * pull requests (each optional, both inclusive). A preset keeps it.
 *
 * @example
 * passesPullRequestRange(2, { min: 1, max: null }) // true
 * parsePullRequestRange({ min: '3', max: 'x' }) // { min: 3, max: null }
 */

/** The bounds, `null` for none. */
export interface PullRequestRange {
  min: number | null
  max: number | null
}

/** No filter. */
export const NO_PULL_REQUEST_RANGE: Readonly<PullRequestRange> = { min: null, max: null }

/**
 * Reads a bound: a whole number from 0, anything else (empty, text, negative) is none.
 *
 * @param value - the value (untrusted; the page may send the text typed).
 */
function parseBound(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null
  const number = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(number) && number >= 0 ? Math.round(number) : null
}

/**
 * Normalizes a range read from a file or sent by the page.
 *
 * @param value - the value (untrusted).
 */
export function parsePullRequestRange(value: unknown): PullRequestRange {
  const raw = (typeof value === 'object' && value !== null ? value : {}) as Record<string, unknown>
  return { min: parseBound(raw.min), max: parseBound(raw.max) }
}

/**
 * Tells whether a range filters anything.
 *
 * @param range - the range.
 */
export function hasPullRequestRange(range: PullRequestRange): boolean {
  return range.min !== null || range.max !== null
}

/**
 * Tells whether a count is in the range.
 *
 * @param count - a repository's pull request count.
 * @param range - the range.
 */
export function passesPullRequestRange(count: number, range: PullRequestRange): boolean {
  return (range.min === null || count >= range.min) && (range.max === null || count <= range.max)
}
