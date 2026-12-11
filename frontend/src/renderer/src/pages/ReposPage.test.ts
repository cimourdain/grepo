import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { flushPromises, mount, type DOMWrapper, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createRouter, createMemoryHistory, type Router } from 'vue-router'

import type { Repository } from '../../../shared/repository'
import { clearMainPageState } from '../repos/main-page-state'
import ReposPage from './ReposPage.vue'
import { defaultAttributes } from '../../../shared/repo-views'

const ALL = defaultAttributes()

/** Builds a repository. */
function repo(folderName: string, cleanName: string): Repository {
  const org = folderName === 'tools' ? 'acme' : 'example'
  return {
    folderName,
    cleanName,
    cleanParts: [{ type: 'text', text: cleanName }],
    branch: null,
    branchParts: [],
    pullRequests: [],
    tags: folderName.startsWith('shop')
      ? ['shop', folderName.endsWith('web') ? 'frontend' : 'backend']
      : [],
    realName: `${org}/${folderName}`,
    path: `/w/${folderName}`,
    remoteUrl: `git@github.com:${org}/${folderName}.git`,
    github: { host: 'github.com', org, name: folderName },
    hasCircleci: false
  }
}

const api = {
  getSettings: vi.fn(),
  getRepositories: vi.fn(),
  getRepoViews: vi.fn(),
  getRepoRules: vi.fn(),
  listGitProfiles: vi.fn(),
  listPresets: vi.fn(),
  runRepositoryAction: vi.fn(),
  getTools: vi.fn(),
  savePreset: vi.fn(),
  updatePreset: vi.fn(),
  deletePreset: vi.fn()
}

/** Mounts the page at an address. */
async function mountPage(path = '/repos'): Promise<{ wrapper: VueWrapper; router: Router }> {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/repos', name: 'repos', component: ReposPage },
      { path: '/repos/preset/:presetName', name: 'repos-preset', component: ReposPage },
      { path: '/settings/:tab?', component: { template: '<div />' } }
    ]
  })
  await router.push(path)
  const wrapper = mount(ReposPage, { global: { plugins: [router] } })
  await flushPromises()
  return { wrapper, router }
}

beforeEach(() => {
  clearMainPageState()
  api.listGitProfiles.mockResolvedValue([])
  api.getSettings.mockResolvedValue({ expandedLocalReposPaths: ['/w'] })
  api.getRepoRules.mockResolvedValue({
    namingRules: [],
    branchRules: [],
    tagRules: [],
    tagStyles: { frontend: { background: '#336699' } }
  })
  api.getRepoViews.mockResolvedValue({
    views: [
      { id: 'default', name: 'Default', fontSize: 16, minItemWidth: 300 },
      { id: 'compact', name: 'Compact', fontSize: 12, minItemWidth: 200 }
    ],
    defaultId: 'default'
  })
  api.getRepositories.mockResolvedValue({
    repositories: [
      repo('shop-api', 'Shop Api'),
      repo('shop-web', 'Shop Web'),
      repo('tools', 'Tools')
    ],
    scannedPaths: ['/w'],
    scannedAt: ''
  })
  api.listPresets.mockResolvedValue([
    {
      name: 'Shop',
      search: '^shop',
      searchMode: 'regex',
      tagFilter: {},
      orgFilter: {},
      viewId: 'default',
      attributes: ALL,
      sort: [{ key: 'name', direction: 'asc' }],
      pullRequestRange: { min: null, max: null },
      sidebarEnabled: true,
      sidebarName: ''
    }
  ])
  api.runRepositoryAction.mockResolvedValue([
    { action: 'github', repository: 'shop-web', status: 'done', message: '' }
  ])
  api.savePreset.mockResolvedValue({ success: true })
  ;(window as unknown as { api: unknown }).api = api
})
afterEach(() => vi.clearAllMocks())

describe('ReposPage', () => {
  it('lists the repositories as cards with the clean name, org and name on two lines, and path', async () => {
    const { wrapper } = await mountPage()
    // The org and the name are hidden until the View menu asks for them.
    expect(wrapper.find('.repository-card-identity').exists()).toBe(false)
    await wrapper.findAll('.popover-menu-trigger')[2]!.trigger('click')
    await wrapper.findAll('.filter-group-toggle')[1]!.trigger('click')
    await wrapper.find('input[aria-label="Show org"]').setValue(true)
    await wrapper.find('input[aria-label="Show name"]').setValue(true)
    const cards = wrapper.findAll('.repository-card')
    expect(cards).toHaveLength(3)
    expect(cards[1]!.find('.repository-card-title').text()).toBe('Shop Web')
    expect(cards[1]!.find('.repository-card-org').text()).toBe('example')
    expect(cards[1]!.find('.repository-card-name').text()).toBe('shop-web')
    expect(cards[1]!.find('.repository-card-path').text()).toBe('shop-web')
    expect(
      cards[0]!
        .findAll('.repository-card-actions button')
        .map((b) => b.attributes('aria-label') ?? b.text())
    ).toEqual(['GitHub', 'Circleci', 'VS Code', 'All'])
    // Github, Circleci and VS Code are icons.
    expect(cards[0]!.findAll('.repository-card-action--icon svg')).toHaveLength(3)
  })

  it('switches to the lazy search of a text, each mode keeping its own text', async () => {
    const { wrapper } = await mountPage()
    const mode = wrapper.find('.repos-search-mode')
    const field = (): HTMLInputElement =>
      wrapper.find('.repos-search-input').element as HTMLInputElement
    await wrapper.find('.repos-search-input').setValue('^tools')
    await mode.trigger('click')
    expect(field().tagName).toBe('TEXTAREA')
    expect(field().value).toBe('')
    expect(mode.attributes('aria-label')).toContain('lazy search')
    await wrapper
      .find('.repos-search-input')
      .setValue('Fix (\nhttps://github.com/example/shop-web/pull/3 and shop-api')
    expect(wrapper.findAll('.repository-card')).toHaveLength(2)
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)

    await mode.trigger('click')
    expect(field().value).toBe('^tools')
    expect(wrapper.findAll('.repository-card')).toHaveLength(1)
    await mode.trigger('click')
    expect(field().value).toContain('shop-api')

    await wrapper.find('button[aria-label="Save preset"]').trigger('click')
    await wrapper.find('input[aria-label="Preset name"]').setValue('Ticket')
    await wrapper.find('.repos-preset-form').trigger('submit')
    await flushPromises()
    expect(api.savePreset.mock.calls[0]![1]).toMatchObject({ searchMode: 'lazy' })
  })

  it('filters with a regular expression and flags an invalid one', async () => {
    const { wrapper } = await mountPage()
    await wrapper.find('.repos-search-input').setValue('^shop-(web|api)$')
    expect(wrapper.findAll('.repository-card')).toHaveLength(2)
    await wrapper.find('.repos-search-input').setValue('(')
    expect(wrapper.find('[role="alert"]').text()).toContain('Invalid regular expression')
    expect(wrapper.findAll('.repository-card')).toHaveLength(3)
  })

  it('runs a card action on that repository only', async () => {
    const { wrapper } = await mountPage()
    await wrapper
      .findAll('.repository-card')[1]!
      .find('.repository-card-action--git')
      .trigger('click')
    expect(api.runRepositoryAction).toHaveBeenCalledWith('git', ['/w/shop-web'])
  })

  it('runs the menu action on the selected repositories', async () => {
    const { wrapper } = await mountPage()
    // Nothing selected: neither the count, nor the action menu, nor Run.
    expect(wrapper.find('.repos-action-menu').exists()).toBe(false)
    expect(wrapper.find('.repos-run').exists()).toBe(false)
    expect(wrapper.find('.repos-select-all').text()).toBe('Select All')
    await wrapper.findAll('.repository-card-select')[0]!.setValue(true)
    await wrapper.findAll('.repository-card-select')[2]!.setValue(true)
    expect(wrapper.find('.repos-select-all').text()).toContain('2 selected')
    await wrapper.find('.repos-action-select').setValue('vscode')
    await wrapper.find('.repos-run').trigger('click')
    expect(api.runRepositoryAction).toHaveBeenCalledWith('vscode', ['/w/shop-api', '/w/tools'])
  })

  it('selects every displayed repository', async () => {
    const { wrapper } = await mountPage()
    await wrapper.find('.repos-search-input').setValue('shop')
    const toggle = wrapper.find('.repos-select-toggle')
    expect(toggle.text()).toBe('Select All')
    await toggle.trigger('click')
    expect(wrapper.find('.repos-select-all').text()).toContain('2 selected')
    expect(toggle.text()).toBe('Unselect all')
    expect(wrapper.find('.repos-action-menu').exists()).toBe(true)

    await toggle.trigger('click')
    expect(wrapper.findAll('.repository-card-select:checked')).toHaveLength(0)
    expect(toggle.text()).toBe('Select All')
    expect(wrapper.find('.repos-action-menu').exists()).toBe(false)

    // With only some selected, it still says "Unselect all", and unselects them.
    await wrapper.findAll('.repository-card-select')[0]!.setValue(true)
    expect(toggle.text()).toBe('Unselect all')
    await toggle.trigger('click')
    expect(wrapper.find('.repos-select-all').text()).toBe('Select All')
  })

  it('saves the search text as a preset', async () => {
    const { wrapper, router } = await mountPage()
    await wrapper.find('.repos-search-input').setValue('-web$')
    await wrapper.findAll('.repos-preset-button')[0]!.trigger('click')
    await wrapper.find('.repos-preset-form input').setValue('Web apps')
    // The saved preset is part of the list read again.
    api.listPresets.mockResolvedValue([
      {
        name: 'Web apps',
        search: '-web$',
        searchMode: 'regex',
        tagFilter: {},
        orgFilter: {},
        viewId: 'default',
        attributes: ALL,
        sort: [{ key: 'name', direction: 'asc' }],
        pullRequestRange: { min: null, max: null },
        sidebarEnabled: true,
        sidebarName: ''
      }
    ])
    await wrapper.find('.repos-preset-form').trigger('submit')
    await flushPromises()
    expect(api.savePreset).toHaveBeenCalledWith('Web apps', {
      search: '-web$',
      searchMode: 'regex',
      tagFilter: {},
      orgFilter: {},
      viewId: 'default',
      attributes: ALL,
      sort: [{ key: 'name', direction: 'asc' }],
      pullRequestRange: { min: null, max: null }
    })
    expect(router.currentRoute.value.fullPath).toBe('/repos/preset/Web%20apps')
  })

  it('opens a preset with its search, and updates it with the current one', async () => {
    api.updatePreset.mockResolvedValue({ success: true })
    const { wrapper } = await mountPage('/repos/preset/Shop')
    expect((wrapper.find('.repos-search-input').element as HTMLInputElement).value).toBe('^shop')
    expect(wrapper.find('h2').text()).toBe('Shop')
    await wrapper.find('.repos-search-input').setValue('^shop-web')
    await wrapper.findAll('.repos-preset-button')[0]!.trigger('click')
    expect(api.updatePreset).toHaveBeenCalledWith('Shop', {
      search: '^shop-web',
      searchMode: 'regex',
      tagFilter: {},
      orgFilter: {},
      viewId: 'default',
      attributes: ALL,
      sort: [{ key: 'name', direction: 'asc' }],
      pullRequestRange: { min: null, max: null }
    })
  })

  it('shows each repository tags', async () => {
    const { wrapper } = await mountPage()
    const tags = wrapper.findAll('.repository-card')[1]!.findAll('.repository-card-tag')
    expect(tags.map((tag) => tag.text())).toEqual(['shop', 'frontend'])
    expect(wrapper.findAll('.repository-card')[2]!.find('.repository-card-tags').exists()).toBe(
      false
    )
  })

  it('filters on tags from the filter popover, tri-state', async () => {
    const { wrapper } = await mountPage()
    await wrapper.find('.popover-menu-trigger').trigger('click')
    await wrapper.findAll('.filter-group-toggle')[1]!.trigger('click')
    const checkbox = (label: string): DOMWrapper<Element> =>
      wrapper.findAll('.tri-state-checkbox').find((box) => box.text().includes(label))!
    expect(wrapper.findAll('.tri-state-checkbox').map((box) => box.text())).toEqual([
      'backend',
      'frontend',
      'shop'
    ])
    await checkbox('frontend').trigger('click') // only
    expect(wrapper.findAll('.repository-card-title').map((t) => t.text())).toEqual(['Shop Web'])
    await checkbox('frontend').trigger('click') // exclude
    expect(wrapper.findAll('.repository-card-title').map((t) => t.text())).toEqual([
      'Shop Api',
      'Tools'
    ])
  })

  it('saves the tag filter in a preset', async () => {
    const { wrapper } = await mountPage()
    await wrapper.find('.popover-menu-trigger').trigger('click')
    await wrapper.findAll('.filter-group-toggle')[1]!.trigger('click')
    await wrapper.findAll('.tri-state-checkbox')[0]!.trigger('click')
    await wrapper.findAll('.repos-preset-button')[0]!.trigger('click')
    await wrapper.find('.repos-preset-form input').setValue('Back')
    api.listPresets.mockResolvedValue([
      {
        name: 'Back',
        search: '',
        searchMode: 'regex',
        tagFilter: { backend: 'only' },
        orgFilter: {},
        viewId: 'default',
        attributes: ALL,
        sort: [{ key: 'name', direction: 'asc' }],
        pullRequestRange: { min: null, max: null },
        sidebarEnabled: true,
        sidebarName: ''
      }
    ])
    await wrapper.find('.repos-preset-form').trigger('submit')
    await flushPromises()
    expect(api.savePreset).toHaveBeenCalledWith('Back', {
      search: '',
      searchMode: 'regex',
      tagFilter: { backend: 'only' },
      orgFilter: {},
      viewId: 'default',
      attributes: ALL,
      sort: [{ key: 'name', direction: 'asc' }],
      pullRequestRange: { min: null, max: null }
    })
  })

  it('renders image parts of a clean name', async () => {
    api.getRepositories.mockResolvedValue({
      repositories: [
        {
          ...repo('shop-web', 'Checkout'),
          cleanParts: [
            { type: 'image', path: '/i.png', src: 'data:image/png;base64,AAAA' },
            { type: 'text', text: 'Checkout' }
          ]
        }
      ],
      scannedPaths: ['/w'],
      scannedAt: ''
    })
    const { wrapper } = await mountPage()
    expect(wrapper.find('.repository-card-title img').attributes('src')).toBe(
      'data:image/png;base64,AAAA'
    )
    expect(wrapper.find('.repository-card-title').text()).toBe('Checkout')
  })

  it('filters on the org from the filter popover, tri-state, and saves it in a preset', async () => {
    const { wrapper } = await mountPage()
    await wrapper.find('.popover-menu-trigger').trigger('click')
    await wrapper.findAll('.filter-group-toggle')[0]!.trigger('click')
    expect(wrapper.findAll('.tri-state-checkbox').map((box) => box.text())).toEqual([
      'acme',
      'example'
    ])
    await wrapper.findAll('.tri-state-checkbox')[0]!.trigger('click') // only acme
    expect(wrapper.findAll('.repository-card-title').map((t) => t.text())).toEqual(['Tools'])
    await wrapper.findAll('.tri-state-checkbox')[0]!.trigger('click') // exclude acme
    expect(wrapper.findAll('.repository-card-title')).toHaveLength(2)

    await wrapper.findAll('.repos-preset-button')[0]!.trigger('click')
    await wrapper.find('.repos-preset-form input').setValue('Not acme')
    api.listPresets.mockResolvedValue([
      {
        name: 'Not acme',
        search: '',
        searchMode: 'regex',
        tagFilter: {},
        orgFilter: { acme: 'exclude' },
        viewId: 'default',
        attributes: ALL,
        sort: [{ key: 'name', direction: 'asc' }],
        pullRequestRange: { min: null, max: null },
        sidebarEnabled: true,
        sidebarName: ''
      }
    ])
    await wrapper.find('.repos-preset-form').trigger('submit')
    await flushPromises()
    expect(api.savePreset).toHaveBeenCalledWith('Not acme', {
      search: '',
      searchMode: 'regex',
      tagFilter: {},
      orgFilter: { acme: 'exclude' },
      viewId: 'default',
      attributes: ALL,
      sort: [{ key: 'name', direction: 'asc' }],
      pullRequestRange: { min: null, max: null }
    })
  })

  it('uses the default view, and switches to another from the View menu', async () => {
    const { wrapper } = await mountPage()
    const grid = wrapper.find('.repos-grid')
    expect(grid.attributes('style')).toContain('font-size: 16px')
    expect(grid.attributes('style')).toContain('minmax(300px, 1fr)')
    await wrapper.findAll('.popover-menu-trigger')[2]!.trigger('click')
    await wrapper.findAll('.filter-group-toggle')[0]!.trigger('click')
    expect(wrapper.findAll('.repos-view-choice').map((c) => c.text())).toEqual([
      'Default (default)',
      'Compact'
    ])
    await wrapper.findAll('.repos-view-choice input')[1]!.setValue(true)
    expect(wrapper.find('.repos-grid').attributes('style')).toContain('font-size: 12px')
    expect(wrapper.find('.repos-grid').attributes('style')).toContain('minmax(200px, 1fr)')
  })

  it('toggles the attributes of the cards', async () => {
    const { wrapper } = await mountPage()
    await wrapper.findAll('.popover-menu-trigger')[2]!.trigger('click')
    await wrapper.findAll('.filter-group-toggle')[1]!.trigger('click')
    const toggle = async (label: string): Promise<void> => {
      await wrapper.find(`input[aria-label="Show ${label}"]`).setValue(false)
    }
    const show = async (label: string): Promise<void> => {
      await wrapper.find(`input[aria-label="Show ${label}"]`).setValue(true)
    }
    await show('org')
    await show('name')
    expect(wrapper.find('.repository-card-org').exists()).toBe(true)
    await toggle('org')
    expect(wrapper.find('.repository-card-org').exists()).toBe(false)
    expect(wrapper.find('.repository-card-name').exists()).toBe(true)
    await toggle('name')
    expect(wrapper.find('.repository-card-identity').exists()).toBe(false)
    await toggle('tags')
    expect(wrapper.find('.repository-card-tags').exists()).toBe(false)
    await toggle('buttons')
    expect(wrapper.find('.repository-card-actions').exists()).toBe(false)
  })

  it('saves the view and the attributes in a preset, and restores them', async () => {
    const { wrapper } = await mountPage()
    await wrapper.findAll('.popover-menu-trigger')[2]!.trigger('click')
    await wrapper.findAll('.filter-group-toggle')[0]!.trigger('click')
    await wrapper.findAll('.repos-view-choice input')[1]!.setValue(true)
    await wrapper.findAll('.filter-group-toggle')[1]!.trigger('click')
    await wrapper.find('input[aria-label="Show tags"]').setValue(false)
    await wrapper.findAll('.repos-preset-button')[0]!.trigger('click')
    await wrapper.find('.repos-preset-form input').setValue('Compact')
    const attributes = { ...ALL, tags: false }
    api.listPresets.mockResolvedValue([
      {
        name: 'Compact',
        search: '',
        searchMode: 'regex',
        tagFilter: {},
        orgFilter: {},
        viewId: 'compact',
        attributes,
        sort: [{ key: 'name', direction: 'asc' }],
        pullRequestRange: { min: null, max: null },
        sidebarEnabled: true,
        sidebarName: ''
      }
    ])
    await wrapper.find('.repos-preset-form').trigger('submit')
    await flushPromises()
    expect(api.savePreset).toHaveBeenCalledWith('Compact', {
      search: '',
      searchMode: 'regex',
      tagFilter: {},
      orgFilter: {},
      viewId: 'compact',
      attributes,
      sort: [{ key: 'name', direction: 'asc' }],
      pullRequestRange: { min: null, max: null }
    })
    // Opening the preset applies them.
    expect(wrapper.find('.repos-grid').attributes('style')).toContain('font-size: 12px')
    expect(wrapper.find('.repository-card-tags').exists()).toBe(false)
  })

  it('sorts by name by default, and by pull request count from the Sort menu, kept in a preset', async () => {
    const withPrs = (count: number): Record<string, unknown>[] =>
      Array.from({ length: count }, (_, number) => ({
        number,
        title: 't',
        url: `https://github.com/example/x/pull/${number}`,
        draft: false
      }))
    api.getRepositories.mockResolvedValue({
      repositories: [
        { ...repo('shop-api', 'Shop Api'), pullRequests: withPrs(1) },
        { ...repo('shop-web', 'Shop Web'), pullRequests: withPrs(3) },
        { ...repo('tools', 'Tools'), pullRequests: withPrs(0) }
      ],
      scannedPaths: ['/w'],
      scannedAt: ''
    })
    const { wrapper } = await mountPage()
    const titles = (): string[] => wrapper.findAll('.repository-card-title').map((t) => t.text())
    expect(titles()).toEqual(['Shop Api', 'Shop Web', 'Tools'])

    await wrapper.findAll('.popover-menu-trigger')[1]!.trigger('click')
    await wrapper.find('input[aria-label="Sort by Pull request count"]').setValue(true)
    await wrapper.find('button[aria-label="Sort by Pull request count earlier"]').trigger('click')
    expect(titles()).toEqual(['Shop Web', 'Shop Api', 'Tools'])

    await wrapper.find('button[aria-label^="Pull request count direction"]').trigger('click')
    expect(titles()).toEqual(['Tools', 'Shop Api', 'Shop Web'])

    await wrapper.findAll('.repos-preset-button')[0]!.trigger('click')
    await wrapper.find('.repos-preset-form input').setValue('By PRs')
    await wrapper.find('.repos-preset-form').trigger('submit')
    await flushPromises()
    expect(api.savePreset.mock.calls.at(-1)![1].sort).toEqual([
      { key: 'pullRequests', direction: 'asc' },
      { key: 'name', direction: 'asc' }
    ])
  })

  it('filters on the pull request count, and keeps the range in a preset', async () => {
    const withPrs = (count: number): Record<string, unknown>[] =>
      Array.from({ length: count }, (_, number) => ({
        number,
        title: 't',
        url: `https://github.com/example/x/pull/${number}`,
        draft: false
      }))
    api.getRepositories.mockResolvedValue({
      repositories: [
        { ...repo('shop-api', 'Shop Api'), pullRequests: withPrs(1) },
        { ...repo('shop-web', 'Shop Web'), pullRequests: withPrs(3) },
        { ...repo('tools', 'Tools'), pullRequests: withPrs(0) }
      ],
      scannedPaths: ['/w'],
      scannedAt: ''
    })
    const { wrapper } = await mountPage()
    const titles = (): string[] => wrapper.findAll('.repository-card-title').map((t) => t.text())
    await wrapper.find('.popover-menu-trigger').trigger('click')
    await wrapper.findAll('.filter-group-toggle')[2]!.trigger('click')

    await wrapper.find('input[aria-label="Minimum pull request count"]').setValue('1')
    expect(titles()).toEqual(['Shop Api', 'Shop Web'])
    await wrapper.find('input[aria-label="Maximum pull request count"]').setValue('2')
    expect(titles()).toEqual(['Shop Api'])
    expect(wrapper.find('.popover-menu-trigger').classes()).toContain(
      'popover-menu-trigger--active'
    )

    await wrapper.findAll('.repos-preset-button')[0]!.trigger('click')
    await wrapper.find('.repos-preset-form input').setValue('One or two')
    await wrapper.find('.repos-preset-form').trigger('submit')
    await flushPromises()
    expect(api.savePreset.mock.calls.at(-1)![1].pullRequestRange).toEqual({ min: 1, max: 2 })

    await wrapper.find('input[aria-label="Minimum pull request count"]').setValue('')
    await wrapper.find('input[aria-label="Maximum pull request count"]').setValue('')
    expect(titles()).toEqual(['Shop Api', 'Shop Web', 'Tools'])
  })

  it('shows only the repositories of a notification, clearing the other filters, until “Show all”', async () => {
    const { wrapper, router } = await mountPage()
    await wrapper.find('.repos-search-input').setValue('tools')
    expect(wrapper.findAll('.repository-card')).toHaveLength(1)

    await router.push('/repos?repos=example%2Fshop-web%2Cexample%2Fshop-api')
    await flushPromises()
    expect(wrapper.findAll('.repository-card-title').map((t) => t.text())).toEqual([
      'Shop Api',
      'Shop Web'
    ])
    expect((wrapper.find('.repos-search-input').element as HTMLInputElement).value).toBe('')
    expect(wrapper.text()).toContain('Showing the repositories with new pull requests (2)')

    await wrapper.find('.repos-message .repos-clear-tags').trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.query.repos).toBeUndefined()
    expect(wrapper.findAll('.repository-card')).toHaveLength(3)
  })

  it('resets the filters, the sort order and the view from the broom button, on Repos only', async () => {
    const { wrapper, router } = await mountPage()
    const buttons = (): string[] =>
      wrapper.findAll('.repos-presets button').map((b) => b.attributes('aria-label') ?? '')
    expect(buttons()).toEqual(['Save preset', 'Reset'])
    expect(wrapper.find('.repos-reset svg').exists()).toBe(true)

    await wrapper.find('.repos-search-input').setValue('tools')
    await wrapper.findAll('.popover-menu-trigger')[2]!.trigger('click')
    await wrapper.findAll('.filter-group-toggle')[0]!.trigger('click')
    await wrapper.findAll('.repos-view-choice input')[1]!.setValue(true) // Compact view
    await wrapper.findAll('.filter-group-toggle')[1]!.trigger('click')
    await wrapper.find('input[aria-label="Show org"]').setValue(true)
    await wrapper.findAll('.popover-menu-trigger')[1]!.trigger('click')
    await wrapper.find('button[aria-label^="Name direction"]').trigger('click') // Z → A
    expect(wrapper.findAll('.repository-card')).toHaveLength(1)

    await wrapper.find('.repos-reset').trigger('click')
    expect((wrapper.find('.repos-search-input').element as HTMLInputElement).value).toBe('')
    expect(wrapper.findAll('.repository-card-title').map((t) => t.text())).toEqual([
      'Shop Api',
      'Shop Web',
      'Tools'
    ])
    expect(wrapper.find('.repos-grid').attributes('style')).toContain('font-size: 16px')
    expect(wrapper.find('.repository-card-org').exists()).toBe(false)

    await router.push('/repos/preset/Shop')
    await flushPromises()
    expect(buttons()).toEqual(['Update preset', 'Delete preset'])
  })

  it('colors tags: the color chosen in Settings, else one from the name', async () => {
    const { wrapper } = await mountPage()
    const [shop, frontend] = wrapper.findAll('.repository-card')[1]!.findAll('.repository-card-tag')
    expect(frontend!.attributes('style')).toContain('background: #336699')
    expect(shop!.attributes('style')).toMatch(/background: #[0-9A-F]{6}/)
    expect(shop!.attributes('style')).not.toBe(frontend!.attributes('style'))
  })

  it('lays the toolbar out in two columns: search to Run on the left, filters to presets on the right', async () => {
    const { wrapper } = await mountPage()
    const columns = [...wrapper.find('.repos-toolbar').element.children].map(
      (column) => column.className
    )
    expect(columns).toEqual(['repos-toolbar-left', 'repos-toolbar-right'])
    const names = (selector: string): string[] =>
      [...wrapper.find(selector).element.children].map((child) => child.className.split(' ')[0]!)
    expect(names('.repos-toolbar-left')).toEqual([
      'repos-search-mode',
      'repos-search',
      'repos-select-all'
    ])
    await wrapper.find('.repository-card-select').setValue(true)
    expect(names('.repos-toolbar-left')).toEqual([
      'repos-search-mode',
      'repos-search',
      'repos-select-all',
      'repos-action-menu'
    ])
    expect(wrapper.find('.repos-toolbar-left .repos-run').exists()).toBe(true)
    expect(names('.repos-toolbar-right')).toEqual([
      'popover-menu',
      'popover-menu',
      'popover-menu',
      'repos-presets'
    ])
    expect(
      wrapper
        .findAll('.repos-toolbar-right .popover-menu-trigger')
        .map((t) => t.attributes('aria-label'))
    ).toEqual(['Filter', 'Sort', 'View'])
  })

  it('fixes the left column (search to Run) to 65% of the page', async () => {
    const { wrapper } = await mountPage()
    // Scoped styles are not applied by the test DOM: the rule is in the component's source.
    const source = readFileSync(resolve(__dirname, 'ReposPage.vue'), 'utf8')
    const rule = /\.repos-toolbar-left \{([^}]*)\}/.exec(source)![1]!
    expect(rule).toMatch(/flex:\s*0 0 65%/)
    expect(rule).toMatch(/max-width:\s*65%/)
    expect(wrapper.find('.repos-toolbar-left').exists()).toBe(true)
  })

  it('shows the icon and the name of the git provider found from the remote', async () => {
    const remotes = [
      'git@gitlab.com:group/sub/a.git',
      'https://gitea.example.org/o/b.git',
      'git@bitbucket.org:o/c.git'
    ]
    api.getRepositories.mockResolvedValue({
      ...(await api.getRepositories()),
      repositories: remotes.map((remoteUrl, index) => ({
        ...repo(`repo-${index}`, 'Repo'),
        remoteUrl
      }))
    })
    const { wrapper } = await mountPage()
    const labels = wrapper
      .findAll('.repository-card')
      .map((card) => card.find('.repository-card-action--git').attributes('aria-label'))
    expect(labels).toEqual(['GitLab', 'Gitea', 'Git provider'])
    for (const card of wrapper.findAll('.repository-card')) {
      expect(card.find('.repository-card-action--git svg').exists()).toBe(true)
    }
  })

  it('prefixes every action of the selector with "Open in "', async () => {
    const { wrapper } = await mountPage()
    await wrapper.find('.repository-card-select').setValue(true)
    expect(wrapper.findAll('.repos-action-select option').map((option) => option.text())).toEqual([
      'Open in Git provider',
      'Open in Circleci',
      'Open in VS Code',
      'Open in All'
    ])
  })

  it('offers a button and an action per enabled tool, and none for a disabled VS Code', async () => {
    api.getTools.mockResolvedValue({
      vscode: { enabled: false, workspaceMode: 'multiple' },
      custom: [{ id: 'z', name: 'Zed', icon: '', command: 'zed {path}' }]
    })
    const { wrapper } = await mountPage()
    const card = wrapper.findAll('.repository-card')[0]!
    expect(
      card
        .findAll('.repository-card-actions button')
        .map((b) => b.attributes('aria-label') ?? b.text())
    ).toEqual(['GitHub', 'Circleci', 'Zed', 'All'])
    await card.find('button[aria-label="Zed"]').trigger('click')
    expect(api.runRepositoryAction).toHaveBeenCalledWith('tool:z', [expect.any(String)])

    await wrapper.find('.repository-card-select').setValue(true)
    expect(
      wrapper
        .findAll('.repos-action-select option')
        .map((o) => [(o.element as HTMLOptionElement).value, o.text()])
    ).toEqual([
      ['git', 'Open in Git provider'],
      ['circleci', 'Open in Circleci'],
      ['tool:z', 'Open in Zed'],
      ['all', 'Open in All']
    ])
    api.getTools.mockResolvedValue(undefined)
  })

  it('sends only structured-cloneable data to the app, as IPC requires', async () => {
    const { wrapper } = await mountPage()
    await wrapper.find('.popover-menu-trigger').trigger('click')
    await wrapper.findAll('.filter-group-toggle')[1]!.trigger('click')
    await wrapper.findAll('.tri-state-checkbox')[0]!.trigger('click')
    await wrapper.findAll('.repos-preset-button')[0]!.trigger('click')
    await wrapper.find('.repos-preset-form input').setValue('Tag only')
    api.listPresets.mockResolvedValue([
      {
        name: 'Tag only',
        search: '',
        searchMode: 'regex',
        tagFilter: { backend: 'only' },
        orgFilter: {},
        viewId: 'default',
        attributes: ALL,
        sort: [{ key: 'name', direction: 'asc' }],
        pullRequestRange: { min: null, max: null },
        sidebarEnabled: true,
        sidebarName: ''
      }
    ])
    await wrapper.find('.repos-preset-form').trigger('submit')
    await flushPromises()
    const filter = api.savePreset.mock.calls[0]![1]
    expect(() => structuredClone(filter)).not.toThrow()
    expect(structuredClone(filter).tagFilter).toEqual({ backend: 'only' })

    await wrapper.findAll('.repos-preset-button')[0]!.trigger('click') // Update preset
    await flushPromises()
    expect(() => structuredClone(api.updatePreset.mock.calls[0]![1])).not.toThrow()
  })

  it('offers the pull requests button only when logged in to a git profile', async () => {
    const loggedOut = await mountPage()
    expect(loggedOut.wrapper.find('.repository-card-action--pull-requests').exists()).toBe(false)
    api.listGitProfiles.mockResolvedValue([
      { id: 'p1', service: 'github', name: 'Work', host: 'github.com', login: { loggedIn: true } }
    ])
    const { wrapper } = await mountPage()
    expect(wrapper.findAll('.repository-card-action--pull-requests')).toHaveLength(3)
    // It comes after the All button.
    const labels = [...wrapper.find('.repository-card-actions').element.children].map((b) =>
      b.className.includes('pull-requests')
        ? 'PR'
        : (b.getAttribute('aria-label') ?? b.textContent?.trim())
    )
    expect(labels).toEqual(['GitHub', 'Circleci', 'VS Code', 'All', 'PR'])
  })

  it('keeps the Repos page filters when a preset is visited, and gives them back on return', async () => {
    api.listPresets.mockResolvedValue([
      {
        name: 'Shop',
        search: '^shop-api',
        searchMode: 'regex',
        tagFilter: { backend: 'only' },
        orgFilter: { acme: 'exclude' },
        viewId: 'compact',
        attributes: { ...ALL, tags: false },
        sort: [{ key: 'name', direction: 'asc' }],
        pullRequestRange: { min: null, max: null },
        sidebarEnabled: true,
        sidebarName: ''
      }
    ])
    const { wrapper, router } = await mountPage()
    // Filters set on the main page: a search, a tag, an attribute hidden.
    await wrapper.find('.repos-search-input').setValue('tools')
    await wrapper.find('.popover-menu-trigger').trigger('click')
    await wrapper.findAll('.filter-group-toggle')[1]!.trigger('click')
    await wrapper.findAll('.tri-state-checkbox')[0]!.trigger('click') // tag backend: only
    await wrapper.findAll('.popover-menu-trigger')[2]!.trigger('click')
    // (the Filter menu stays open in this DOM: its three groups come first)
    await wrapper.findAll('.filter-group-toggle')[4]!.trigger('click')
    await wrapper.find('input[aria-label="Show buttons"]').setValue(false)

    await router.push('/repos/preset/Shop')
    await flushPromises()
    const input = (): string =>
      (wrapper.find('.repos-search-input').element as HTMLInputElement).value
    expect(input()).toBe('^shop-api') // the preset's own state
    await wrapper.find('.repos-search-input').setValue('changed during the visit')

    await router.push('/repos')
    await flushPromises()
    expect(input()).toBe('tools') // the main page's, not the preset's, nor the visit's
    expect(wrapper.find('.repository-card-actions').exists()).toBe(false)
    const tagBoxes = wrapper.findAll('.tri-state-checkbox') // (the Filter menu is still open)
    expect(tagBoxes[0]!.attributes('data-state')).toBe('only')

    // The preset itself was not changed by the visit.
    await router.push('/repos/preset/Shop')
    await flushPromises()
    expect(input()).toBe('^shop-api')
  })

  it('keeps the Repos page filters when another page is visited and the page is mounted again', async () => {
    const first = await mountPage()
    await first.wrapper.find('.repos-search-input').setValue('shop-web')
    first.wrapper.unmount()
    const second = await mountPage()
    expect((second.wrapper.find('.repos-search-input').element as HTMLInputElement).value).toBe(
      'shop-web'
    )
  })
})
