/**
 * The pull requests page (Github → Pull Requests): a GitHub search query, and the pull requests
 * it finds with what the page lists of each: title, author, CI status and repository.
 *
 * @example
 * DEFAULT_PULL_REQUESTS_QUERY // 'is:pr (review-requested:@me OR author:@me) state:open …'
 * statusLabel('success') // 'Success'
 */

/** The query the page starts with. */
export const DEFAULT_PULL_REQUESTS_QUERY =
  'is:pr (review-requested:@me OR author:@me) state:open archived:false sort:updated-desc -draft:true status:success -review:approved'

/** The longest query the main process accepts. */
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

/** The answer of the search. */
export type PullRequestSearchResult =
  | { success: true; pullRequests: FoundPullRequest[]; total: number }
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
