/**
 * The background fetch of the pull requests: it runs the search of the pull request settings and
 * saves the result (replacing the previous one) for the Repos page. It runs when asked ("Force
 * refresh"), and by itself every `refreshMinutes` when that is set. A fetch already running is
 * not started twice. The pull requests a fetch finds that the previous one didn't have are reported
 * (the first fetch reports none). The clock and the network are injected.
 *
 * @example
 * const refresher = new PullRequestsRefresher({ settings, store, search, isLoggedIn })
 * refresher.reschedule() // starts the timer when a frequency is set
 * await refresher.refresh()
 */
import type {
  PullRequestRefreshStatus,
  PullRequestSettings
} from '../../shared/github-pull-request-settings'
import {
  newPullRequests,
  type FoundPullRequest,
  type SavedPullRequests
} from '../../shared/github-pull-requests'

/** What the refresher needs. */
export interface RefresherDependencies {
  settings: { read: () => PullRequestSettings }
  store: { read: () => SavedPullRequests; write: (saved: SavedPullRequests) => void }
  /** Runs a search query. */
  search: (query: string) => Promise<{ pullRequests: FoundPullRequest[]; total: number }>
  isLoggedIn: () => boolean
  /** Told of the pull requests a fetch found that the previous one didn't have. */
  onNewPullRequests?: (pullRequests: FoundPullRequest[]) => void
  now?: () => Date
  setInterval?: (callback: () => void, ms: number) => unknown
  clearInterval?: (timer: unknown) => void
}

export class PullRequestsRefresher {
  private timer: unknown = null
  private running: Promise<PullRequestRefreshStatus> | null = null
  private error = ''

  /** @param deps - the stores and system pieces. */
  constructor(private readonly deps: RefresherDependencies) {}

  /** What the settings page shows of the background fetch. */
  status(): PullRequestRefreshStatus {
    const saved = this.deps.store.read()
    return {
      lastRefreshedAt: saved.searchedAt,
      total: saved.total,
      error: this.error,
      running: this.running !== null
    }
  }

  /**
   * Fetches the pull requests now and saves them. A failure is kept in the status, not thrown.
   *
   * @returns the status after the fetch; the running fetch's when there is one.
   */
  refresh(): Promise<PullRequestRefreshStatus> {
    if (this.running) return this.running
    this.running = this.fetch().finally(() => {
      this.running = null
    })
    return this.running
  }

  /** Runs one fetch. */
  private async fetch(): Promise<PullRequestRefreshStatus> {
    if (!this.deps.isLoggedIn()) {
      this.error = 'You are not logged in to GitHub.'
      return this.status()
    }
    const query = this.deps.settings.read().query
    try {
      const { pullRequests, total } = await this.deps.search(query)
      const previous = this.deps.store.read()
      this.deps.store.write({
        query,
        searchedAt: (this.deps.now?.() ?? new Date()).toISOString(),
        total,
        pullRequests
      })
      this.error = ''
      // The first fetch has nothing to compare with: everything would be new.
      const fresh =
        previous.searchedAt === '' ? [] : newPullRequests(previous.pullRequests, pullRequests)
      if (fresh.length > 0) this.notify(fresh)
    } catch (error) {
      this.error = error instanceof Error ? error.message : String(error)
    }
    return { ...this.status(), running: false }
  }

  /**
   * Tells the new pull requests; a failing listener doesn't fail the fetch.
   *
   * @param pullRequests - the new pull requests.
   */
  private notify(pullRequests: FoundPullRequest[]): void {
    try {
      this.deps.onNewPullRequests?.(pullRequests)
    } catch {
      // A notification that can't be shown isn't a failed fetch.
    }
  }

  /**
   * Starts, restarts or stops the timer from the saved frequency. When there is one, a fetch runs
   * right away too (the saved result may be old); the ticks skip while logged out.
   */
  reschedule(): void {
    this.stop()
    const minutes = this.deps.settings.read().refreshMinutes
    if (minutes === null) return
    const set = this.deps.setInterval ?? ((callback, ms) => setInterval(callback, ms))
    this.timer = set(() => {
      if (this.deps.isLoggedIn()) void this.refresh()
    }, minutes * 60_000)
    ;(this.timer as { unref?: () => void } | null)?.unref?.()
    if (this.deps.isLoggedIn()) void this.refresh()
  }

  /** Stops the timer. */
  stop(): void {
    if (this.timer === null) return
    ;(this.deps.clearInterval ?? ((timer) => clearInterval(timer as NodeJS.Timeout)))(this.timer)
    this.timer = null
  }
}
