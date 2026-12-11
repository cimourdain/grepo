/**
 * The mock pages of the theme preview (`ThemeAppPreview.vue`) and which variables each one shows,
 * read from the components' own styles so that it can't fall behind them.
 *
 * @example
 * pageShowing(['--color-danger-soft'], 'repos') // 'pull-requests'
 */
import type { Component } from 'vue'

import PreviewPullRequestsPage from './PreviewPullRequestsPage.vue'
import pullRequestsSource from './PreviewPullRequestsPage.vue?raw'
import PreviewReposPage from './PreviewReposPage.vue'
import reposSource from './PreviewReposPage.vue?raw'
import PreviewSettingsPage from './PreviewSettingsPage.vue'
import settingsSource from './PreviewSettingsPage.vue?raw'
import frameSource from './ThemeAppPreview.vue?raw'

export type PreviewPage = 'repos' | 'pull-requests' | 'settings'

/** Every mock page, with the source its styles are in. */
export const previewPages: ReadonlyArray<{
  key: PreviewPage
  label: string
  component: Component
  source: string
}> = [
  { key: 'repos', label: 'Repos', component: PreviewReposPage, source: reposSource },
  {
    key: 'pull-requests',
    label: 'Pull requests',
    component: PreviewPullRequestsPage,
    source: pullRequestsSource
  },
  { key: 'settings', label: 'Settings', component: PreviewSettingsPage, source: settingsSource }
]

/**
 * Chooses the page to show after variables changed: the current one when it shows one of them
 * (the window around the page counts), otherwise the first page showing one.
 *
 * @param changed - the variables that changed.
 * @param current - the page shown.
 */
export function pageShowing(changed: readonly string[], current: PreviewPage): PreviewPage {
  const reads = (source: string): boolean =>
    changed.some((token) => source.includes(`var(${token})`))
  const shown = previewPages.find((page) => page.key === current)!
  if (reads(frameSource) || reads(shown.source)) return current
  return previewPages.find((page) => reads(page.source))?.key ?? current
}
