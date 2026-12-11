/**
 * The pull requests page (Github → Pull Requests): a GitHub search query, and the pull requests
 * it finds with what the page lists of each: title, author, CI status and repository.
 *
 * @example
 * DEFAULT_PULL_REQUESTS_QUERY // 'is:pr (review-requested:@me OR author:@me) state:open …'
 * statusLabel('success') // 'Success'
 */

import type { PullRequest } from './github-orgs'
import type { NamePart } from './repo-rules'

/** The query the page starts with. */
export const DEFAULT_PULL_REQUESTS_QUERY =
  'is:pr (review-requested:@me OR author:@me) state:open archived:false sort:updated-desc -draft:true status:success -review:approved'

/** The longest query the app accepts. */
export const MAX_QUERY_LENGTH = 500

/** The CI status of a pull request's last commit; `none` when it has no checks. */
export type PullRequestStatus = 'success' | 'failure' | 'pending' | 'error' | 'none'

/** The labels of the statuses. */
export const statusLabels: Readonly<Record<PullRequestStatus, string>> = {
  success: 'Success',
  failure: 'Failure',
  pending: 'Pending',
  error: 'Error',
  none: 'No checks'
}

/** A pull request found by the search. */
export interface FoundPullRequest {
  number: number
  title: string
  /** The pull request's web address. */
  url: string
  /** The author's login, empty when the account no longer exists. */
  author: string
  status: PullRequestStatus
  draft: boolean
  /** The repository's organization and name. */
  org: string
  name: string
  /** The repository's home page. */
  repositoryUrl: string
}

/** A pull request as the page lists it: its repository's displayed name and tags come from the rules. */
export interface ListedPullRequest extends FoundPullRequest {
  /** The repository's name, built by the naming rules (texts and images). */
  nameParts: NamePart[]
  /** The tags the tag rules give its repository. */
  tags: string[]
  /** The git profile it was fetched with (its id). */
  profile: string
}

/** What the last search saved. */
export interface SavedPullRequests {
  query: string
  /** When it ran (ISO 8601); empty before the first search. */
  searchedAt: string
  total: number
  pullRequests: FoundPullRequest[]
}

/** What the last background fetch saved, with its pull requests named and tagged by the rules. */
export interface SavedPullRequestsView extends Omit<SavedPullRequests, 'pullRequests'> {
  pullRequests: ListedPullRequest[]
}

/** The answer of the search. */
export type PullRequestSearchResult =
  | { success: true; pullRequests: ListedPullRequest[]; total: number }
  | { success: false; message: string }

/**
 * Turns the state of GitHub's check rollup into a status.
 *
 * @param state - `SUCCESS`, `FAILURE`, `ERROR`, `PENDING`, `EXPECTED`, or nothing.
 */
export function statusOf(state: unknown): PullRequestStatus {
  switch (state) {
    case 'SUCCESS':
      return 'success'
    case 'FAILURE':
      return 'failure'
    case 'ERROR':
      return 'error'
    case 'PENDING':
    case 'EXPECTED':
      return 'pending'
    default:
      return 'none'
  }
}

/**
 * Checks a query sent by the page.
 *
 * @param query - the query (untrusted).
 * @returns the trimmed query, `null` when it is empty, too long or not a text.
 */
export function parseQuery(query: unknown): string | null {
  if (typeof query !== 'string') return null
  const trimmed = query.trim()
  return trimmed === '' || trimmed.length > MAX_QUERY_LENGTH ? null : trimmed
}

/**
 * Finds the local repository a pull request belongs to: the one whose GitHub remote has the same
 * org and name (GitHub names are case-insensitive).
 *
 * @param repositories - the local repositories.
 * @param org - the pull request's repository organization.
 * @param name - its name.
 * @returns the local repository, `undefined` when it isn't in the library.
 */
export function findLocalRepository<T extends { github: { org: string; name: string } | null }>(
  repositories: readonly T[],
  org: string,
  name: string
): T | undefined {
  return repositories.find(
    (repository) =>
      repository.github?.org.toLowerCase() === org.toLowerCase() &&
      repository.github.name.toLowerCase() === name.toLowerCase()
  )
}

/**
 * Lists the pull requests of a saved search that are in a repository (names are case-insensitive).
 *
 * @param pullRequests - what the search found.
 * @param org - the repository's GitHub org.
 * @param name - the repository's GitHub name.
 * @returns the pull requests as a repository card shows them.
 */
export function pullRequestsOf(
  pullRequests: readonly FoundPullRequest[],
  org: string,
  name: string
): PullRequest[] {
  return pullRequests
    .filter(
      (found) =>
        found.org.toLowerCase() === org.toLowerCase() &&
        found.name.toLowerCase() === name.toLowerCase()
    )
    .map((found) => ({
      number: found.number,
      title: found.title,
      url: found.url,
      draft: found.draft
    }))
}

/**
 * Finds the pull requests of a fetch that the previous fetch didn't have (compared by address).
 *
 * @param previous - what the previous fetch found.
 * @param current - what this fetch found.
 */
export function newPullRequests(
  previous: readonly FoundPullRequest[],
  current: readonly FoundPullRequest[]
): FoundPullRequest[] {
  const known = new Set(previous.map((found) => found.url))
  return current.filter((found) => !known.has(found.url))
}

/**
 * Lists the repositories of some pull requests as `org/name` keys, lower case, without duplicates.
 *
 * @param pullRequests - the pull requests.
 */
export function repositoryKeys(pullRequests: readonly FoundPullRequest[]): string[] {
  return [...new Set(pullRequests.map((found) => `${found.org}/${found.name}`.toLowerCase()))]
}

/**
 * Writes the system notification of new pull requests.
 *
 * @param pullRequests - the new pull requests (at least one).
 * @example
 * notificationOf([pr]) // { title: 'New pull request', body: '1 new pull request in example/api' }
 */
export function notificationOf(pullRequests: readonly FoundPullRequest[]): {
  title: string
  body: string
} {
  const repositories = [
    ...new Map(
      pullRequests.map((found) => [
        `${found.org}/${found.name}`.toLowerCase(),
        `${found.org}/${found.name}`
      ])
    ).values()
  ]
  const shown = repositories.slice(0, 3).join(', ')
  const more = repositories.length > 3 ? ` and ${repositories.length - 3} more` : ''
  const count = pullRequests.length
  return {
    title: count === 1 ? 'New pull request' : 'New pull requests',
    body: `${count} new pull request${count === 1 ? '' : 's'} in ${shown}${more}`
  }
}

/**
 * Gives the address of the Repos page filtered on repositories.
 *
 * @param keys - the repositories as `org/name`.
 */
export function repositoriesRoute(keys: readonly string[]): string {
  return `/repos?repos=${encodeURIComponent(keys.join(','))}`
}

/**
 * Reads the repositories of the Repos page's `repos` query.
 *
 * @param value - the query value (untrusted).
 * @returns the `org/name` keys, lower case.
 */
export function parseRepositoriesQuery(value: unknown): string[] {
  const text = Array.isArray(value) ? value[0] : value
  if (typeof text !== 'string') return []
  return [
    ...new Set(
      text
        .split(',')
        .map((key) => key.trim().toLowerCase())
        .filter((key) => /^[a-z0-9_.-]+\/[a-z0-9_.-]+$/.test(key))
    )
  ]
}

/** The orders the pull requests page offers. */
export const pullRequestSorts = ['fetched', 'repository', 'title', 'author', 'status'] as const

/** One of those orders. */
export type PullRequestSort = (typeof pullRequestSorts)[number]

/** What each order is called. */
export const pullRequestSortLabels: Readonly<Record<PullRequestSort, string>> = {
  fetched: 'As fetched',
  repository: 'Repository',
  title: 'Title',
  author: 'Author',
  status: 'Status'
}

/** What the pull requests page filters on. */
export interface PullRequestFilter {
  /** Text found in the title, the number, the author, the repository or the tags (any case). */
  text: string
  /** A status, or `all`. */
  status: PullRequestStatus | 'all'
  /** A git profile (its id), or `all`. */
  profile: string
}

/**
 * Filters and sorts pull requests for display (the list is not changed).
 *
 * @param pullRequests - the pull requests, in the order they were fetched.
 * @param filter - what to keep.
 * @param sort - the order.
 */
export function arrangePullRequests(
  pullRequests: readonly ListedPullRequest[],
  filter: PullRequestFilter,
  sort: PullRequestSort
): ListedPullRequest[] {
  const text = filter.text.trim().toLowerCase()
  const kept = pullRequests.filter((pullRequest) => {
    if (filter.status !== 'all' && pullRequest.status !== filter.status) return false
    if (filter.profile !== 'all' && pullRequest.profile !== filter.profile) return false
    if (text === '') return true
    const haystack = [
      pullRequest.title,
      `#${pullRequest.number}`,
      pullRequest.author,
      `${pullRequest.org}/${pullRequest.name}`,
      ...pullRequest.tags
    ]
      .join('\n')
      .toLowerCase()
    return haystack.includes(text)
  })
  const key = (pullRequest: ListedPullRequest): string =>
    ({
      fetched: '',
      repository: `${pullRequest.org}/${pullRequest.name}`,
      title: pullRequest.title,
      author: pullRequest.author,
      status: pullRequest.status
    })[sort].toLowerCase()
  // `sort` is stable: the fetched order breaks the ties.
  return sort === 'fetched' ? kept : [...kept].sort((a, b) => key(a).localeCompare(key(b)))
}
