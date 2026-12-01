import { describe, expect, it, vi } from 'vitest'

import type { SavedPullRequests } from '../../shared/github-pull-requests'
import { PullRequestsRefresher } from './pull-requests-refresher'

/** A refresher with fakes, and what it did. */
function setup(options: { minutes?: number | null; loggedIn?: boolean } = {}): {
  onNew: ReturnType<typeof vi.fn>
  refresher: PullRequestsRefresher
  search: ReturnType<typeof vi.fn>
  written: SavedPullRequests[]
  tick: () => void
  timers: { set: number[]; cleared: number }
} {
  const written: SavedPullRequests[] = []
  let tick: () => void = () => {}
  const timers = { set: [] as number[], cleared: 0 }
  const onNew = vi.fn()
  const search = vi.fn().mockResolvedValue({ pullRequests: [], total: 4 })
  const refresher = new PullRequestsRefresher({
    settings: { read: () => ({ query: 'is:pr', refreshMinutes: options.minutes ?? null }) },
    store: {
      read: () => written.at(-1) ?? { query: '', searchedAt: '', total: 0, pullRequests: [] },
      write: (saved) => written.push(saved)
    },
    search,
    isLoggedIn: () => options.loggedIn ?? true,
    onNewPullRequests: onNew,
    now: () => new Date('2026-01-01T10:00:00Z'),
    setInterval: (callback, ms) => {
      tick = callback
      timers.set.push(ms)
      return 1
    },
    clearInterval: () => {
      timers.cleared++
    }
  })
  return { onNew, refresher, search, written, tick: () => tick(), timers }
}

describe('PullRequestsRefresher', () => {
  it('fetches with the settings query and replaces the saved result', async () => {
    const { refresher, search, written } = setup()
    const status = await refresher.refresh()
    expect(search).toHaveBeenCalledWith('is:pr')
    expect(written).toEqual([
      { query: 'is:pr', searchedAt: '2026-01-01T10:00:00.000Z', total: 4, pullRequests: [] }
    ])
    expect(status).toEqual({
      lastRefreshedAt: '2026-01-01T10:00:00.000Z',
      total: 4,
      error: '',
      running: false
    })
  })

  it('keeps the previous result and says why when the fetch fails, then recovers', async () => {
    const { refresher, search, written } = setup()
    search.mockRejectedValueOnce(new Error('GitHub could not be reached.'))
    expect((await refresher.refresh()).error).toBe('GitHub could not be reached.')
    expect(written).toHaveLength(0)
    expect((await refresher.refresh()).error).toBe('')
  })

  it('does not fetch twice at once, nor when logged out', async () => {
    const { refresher, search } = setup()
    await Promise.all([refresher.refresh(), refresher.refresh()])
    expect(search).toHaveBeenCalledTimes(1)

    const out = setup({ loggedIn: false })
    expect((await out.refresher.refresh()).error).toMatch(/not logged in/)
    expect(out.search).not.toHaveBeenCalled()
  })

  it('runs by itself at the saved frequency, and not without one', async () => {
    const none = setup({ minutes: null })
    none.refresher.reschedule()
    expect(none.timers.set).toEqual([])

    const auto = setup({ minutes: 15 })
    auto.refresher.reschedule()
    expect(auto.timers.set).toEqual([15 * 60_000])
    expect(auto.search).toHaveBeenCalledTimes(1) // right away
    await auto.refresher.refresh()
    auto.tick()
    await auto.refresher.refresh()
    expect(auto.search.mock.calls.length).toBeGreaterThanOrEqual(2)

    auto.refresher.reschedule()
    expect(auto.timers.cleared).toBe(1) // the former timer is stopped
  })

  it('does not fetch on a tick while logged out', () => {
    const out = setup({ minutes: 5, loggedIn: false })
    out.refresher.reschedule()
    out.tick()
    expect(out.search).not.toHaveBeenCalled()
  })

  it('reports the pull requests the previous fetch did not have, but not on the first fetch', async () => {
    const pr = (number: number): Record<string, unknown> => ({
      number,
      url: `https://github.com/example/api/pull/${number}`,
      org: 'example',
      name: 'api'
    })
    const { refresher, search, onNew } = setup()
    search.mockResolvedValueOnce({ pullRequests: [pr(1)], total: 1 })
    await refresher.refresh()
    expect(onNew).not.toHaveBeenCalled() // nothing to compare with

    search.mockResolvedValueOnce({ pullRequests: [pr(1), pr(2)], total: 2 })
    await refresher.refresh()
    expect(onNew).toHaveBeenCalledTimes(1)
    expect(onNew.mock.calls[0]![0].map((p: { number: number }) => p.number)).toEqual([2])

    search.mockResolvedValueOnce({ pullRequests: [pr(1), pr(2)], total: 2 })
    await refresher.refresh()
    expect(onNew).toHaveBeenCalledTimes(1) // nothing new

    onNew.mockImplementation(() => {
      throw new Error('no notification service')
    })
    search.mockResolvedValueOnce({ pullRequests: [pr(1), pr(2), pr(3)], total: 3 })
    expect((await refresher.refresh()).error).toBe('') // a failing listener isn't a failed fetch
  })
})
