/**
 * Saves the result of the last pull requests search (`github-pull-requests.json` in the
 * configuration folder), replacing the previous one at each search, so the Repos page can show
 * each repository's pull requests without asking GitHub. Logging out clears it.
 *
 * @example
 * store.write({ query: 'is:pr', searchedAt: new Date().toISOString(), total: 0, pullRequests: [] })
 */
import type { FoundPullRequest, SavedPullRequests } from '../../shared/github-pull-requests'
import type { ConfigLocation } from '../config/config-location'
import { readJsonFile, writeJsonFile } from '../config/json-file'

/** The saved result of a first start: nothing. */
const EMPTY: Readonly<SavedPullRequests> = { query: '', searchedAt: '', total: 0, pullRequests: [] }

export class PullRequestsStore {
  /** @param location - where the configuration lives. */
  constructor(private readonly location: ConfigLocation) {}

  /** The saved result; empty before the first search. */
  read(): SavedPullRequests {
    const raw = readJsonFile<Partial<SavedPullRequests>>(
      this.location.file('github-pull-requests.json'),
      {}
    )
    return {
      query: typeof raw.query === 'string' ? raw.query : '',
      searchedAt: typeof raw.searchedAt === 'string' ? raw.searchedAt : '',
      total: typeof raw.total === 'number' ? raw.total : 0,
      pullRequests: Array.isArray(raw.pullRequests)
        ? (raw.pullRequests as FoundPullRequest[]).filter(
            (found) =>
              typeof found?.org === 'string' &&
              typeof found.name === 'string' &&
              typeof found.url === 'string'
          )
        : []
    }
  }

  /**
   * Saves a result, replacing the previous one.
   *
   * @param saved - the search and what it found.
   */
  write(saved: SavedPullRequests): void {
    writeJsonFile(this.location.file('github-pull-requests.json'), saved)
  }

  /** Forgets the result. */
  clear(): void {
    this.write({ ...EMPTY })
  }
}
