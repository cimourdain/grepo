/**
 * The sort order of the Repos page: an ordered list of criteria, each an attribute (the
 * repository's displayed name, its pull request count) and a direction. The first criterion
 * decides, the next ones break its ties, and what remains tied keeps its order. A preset keeps it.
 *
 * @example
 * parseSort(undefined) // [{ key: 'name', direction: 'asc' }]
 * sortRepositories(repositories, [{ key: 'pullRequests', direction: 'desc' }])
 */
import type { Repository } from './repository'

/** The attributes repositories can be sorted on. */
export const sortKeys = ['name', 'pullRequests'] as const

/** One of them. */
export type SortKey = (typeof sortKeys)[number]

/** The direction of a criterion. */
export type SortDirection = 'asc' | 'desc'

/** One criterion. */
export interface SortCriterion {
  key: SortKey
  direction: SortDirection
}

/** The labels of the attributes. */
export const sortKeyLabels: Readonly<Record<SortKey, string>> = {
  name: 'Name',
  pullRequests: 'Pull request count'
}

/** The labels of each direction, by attribute. */
export const sortDirectionLabels: Readonly<
  Record<SortKey, Readonly<Record<SortDirection, string>>>
> = {
  name: { asc: 'A → Z', desc: 'Z → A' },
  pullRequests: { asc: 'Fewest first', desc: 'Most first' }
}

/** The direction an attribute starts with when it is turned on. */
const FIRST_DIRECTION: Readonly<Record<SortKey, SortDirection>> = {
  name: 'asc',
  pullRequests: 'desc'
}

/** The order of a first start: by name. */
export const DEFAULT_SORT: readonly SortCriterion[] = [{ key: 'name', direction: 'asc' }]

/**
 * Normalizes a sort read from a file or sent by the page: what isn't a valid, new criterion is
 * dropped; anything but a list becomes the default sort, an empty list means no sorting.
 *
 * @param value - the value (untrusted).
 */
export function parseSort(value: unknown): SortCriterion[] {
  if (!Array.isArray(value)) return DEFAULT_SORT.map((criterion) => ({ ...criterion }))
  const sort: SortCriterion[] = []
  for (const item of value as Array<Record<string, unknown> | null>) {
    const key = item?.key
    if (!(sortKeys as readonly unknown[]).includes(key)) continue
    if (sort.some((criterion) => criterion.key === key)) continue
    sort.push({
      key: key as SortKey,
      direction: item?.direction === 'desc' ? 'desc' : 'asc'
    })
  }
  return sort
}

/**
 * Compares two repositories on one attribute.
 *
 * @param a - the first repository.
 * @param b - the second.
 * @param key - the attribute.
 */
function compare(a: Repository, b: Repository, key: SortKey): number {
  if (key === 'pullRequests') return a.pullRequests.length - b.pullRequests.length
  return a.cleanName.localeCompare(b.cleanName, undefined, { sensitivity: 'base' })
}

/**
 * Sorts repositories.
 *
 * @param repositories - the repositories.
 * @param sort - the criteria, the first deciding.
 * @returns a new list; without criteria, the same order.
 */
export function sortRepositories(
  repositories: readonly Repository[],
  sort: readonly SortCriterion[]
): Repository[] {
  return [...repositories].sort((a, b) => {
    for (const criterion of sort) {
      const result = compare(a, b, criterion.key)
      if (result !== 0) return criterion.direction === 'desc' ? -result : result
    }
    return 0
  })
}

/** An attribute as the sort menu lists it. */
export interface SortRow {
  key: SortKey
  direction: SortDirection
  /** Whether it is one of the criteria. */
  active: boolean
}

/**
 * Lists every attribute for the menu: the criteria in order, then the attributes not used.
 *
 * @param sort - the criteria.
 */
export function sortRows(sort: readonly SortCriterion[]): SortRow[] {
  const rows: SortRow[] = sort.map((criterion) => ({ ...criterion, active: true }))
  for (const key of sortKeys) {
    if (!sort.some((criterion) => criterion.key === key)) {
      rows.push({ key, direction: FIRST_DIRECTION[key], active: false })
    }
  }
  return rows
}

/**
 * Turns an attribute on (last criterion) or off.
 *
 * @param sort - the criteria.
 * @param key - the attribute.
 * @param active - whether it is used.
 */
export function withSortKey(
  sort: readonly SortCriterion[],
  key: SortKey,
  active: boolean
): SortCriterion[] {
  const others = sort.filter((criterion) => criterion.key !== key)
  if (!active) return others
  const current = sort.find((criterion) => criterion.key === key)
  return [...others, current ?? { key, direction: FIRST_DIRECTION[key] }]
}

/**
 * Changes the direction of a criterion.
 *
 * @param sort - the criteria.
 * @param key - the attribute.
 * @param direction - the new direction.
 */
export function withSortDirection(
  sort: readonly SortCriterion[],
  key: SortKey,
  direction: SortDirection
): SortCriterion[] {
  return sort.map((criterion) => (criterion.key === key ? { key, direction } : { ...criterion }))
}

/**
 * Moves a criterion one place.
 *
 * @param sort - the criteria.
 * @param key - the attribute.
 * @param offset - -1 for earlier (more important), 1 for later.
 */
export function withMovedSortKey(
  sort: readonly SortCriterion[],
  key: SortKey,
  offset: -1 | 1
): SortCriterion[] {
  const next = sort.map((criterion) => ({ ...criterion }))
  const index = next.findIndex((criterion) => criterion.key === key)
  const target = index + offset
  if (index < 0 || target < 0 || target >= next.length) return next
  const [moved] = next.splice(index, 1)
  next.splice(target, 0, moved!)
  return next
}
