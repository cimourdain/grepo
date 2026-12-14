import { flushPromises, mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'

import AppSidebar from './AppSidebar.vue'

/** Mounts the sidebar at an address. */
async function sidebarAt(
  path: string,
  loggedIn = false,
  updates: Record<string, unknown> = {}
): Promise<ReturnType<typeof mount>> {
  ;(window as unknown as { api: unknown }).api = {
    listGitProfiles: async () => [
      { id: 'p1', service: 'github', name: 'Work', host: 'github.com', login: { loggedIn } },
      { id: 'p2', service: 'gitlab', name: 'Lab', host: 'gitlab.com', login: { loggedIn: false } }
    ],
    ...updates
  }
  const stub = { template: '<div />' }
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/repos', name: 'repos', component: stub },
      { path: '/settings/:tab?', name: 'settings', component: stub },
      { path: '/about', name: 'about', component: stub },
      { path: '/git/pull-requests/:profile?', name: 'git-pull-requests', component: stub }
    ]
  })
  await router.push(path)
  const wrapper = mount(AppSidebar, { global: { plugins: [router] } })
  await flushPromises()
  return wrapper
}

/** Whether a `v-show` element is shown (jsdom has no layout: the style tells). */
function shown(element: { attributes: (name: string) => string | undefined }): boolean {
  return !(element.attributes('style') ?? '').includes('display: none')
}

describe('AppSidebar', () => {
  it('lists Repos, then Settings and About at the bottom, About after Settings', async () => {
    const wrapper = await sidebarAt('/repos')
    const links = wrapper.findAll('a.sidebar-link').map((link) => link.text())
    expect(links).toEqual([
      'Repos',
      'General',
      'Git',
      'Tools',
      'Renaming rules',
      'Tags',
      'View',
      'Theme',
      'Updates',
      'Import/Export',
      'About'
    ])
    expect(wrapper.find('.sidebar-bottom button').text()).toBe('Settings')
    expect(wrapper.find('.sidebar-bottom a[href="/about"]').exists()).toBe(true)
    expect(wrapper.find('a[href="/about"] svg').exists()).toBe(true)
  })

  it('tags the Updates entry of Settings, not About, while a newer release is known', async () => {
    let change: (update: unknown) => void = () => {}
    const wrapper = await sidebarAt('/repos', false, {
      getAvailableUpdate: async () => null,
      onAvailableUpdateChanged: (listener: typeof change) => {
        change = listener
        return () => {}
      }
    })
    expect(wrapper.find('.sidebar-tag').exists()).toBe(false)

    change({ status: 'available', latestVersion: '0.3.0' })
    await flushPromises()
    expect(wrapper.find('a[href="/settings/updates"] .sidebar-tag').text()).toBe('update')
    // Folded, the Settings entry carries the tag too, so that it is seen.
    expect(wrapper.find('.sidebar-toggle .sidebar-tag').text()).toBe('update')
    expect(wrapper.find('a[href="/about"] .sidebar-tag').exists()).toBe(false)

    change(null)
    await flushPromises()
    expect(wrapper.find('.sidebar-tag').exists()).toBe(false)
  })

  it('highlights the current entry', async () => {
    const wrapper = await sidebarAt('/about')
    expect(wrapper.find('a[href="/about"]').classes()).toContain('sidebar-link--active')
    expect(wrapper.find('.sidebar-toggle').classes()).not.toContain('sidebar-link--active')
  })

  it('shows the Git entry, its Pull Requests page and one page per logged-in profile', async () => {
    const out = await sidebarAt('/repos')
    expect(out.find('a[href="/git/pull-requests"]').exists()).toBe(false)

    const wrapper = await sidebarAt('/git/pull-requests', true)
    const links = wrapper.findAll('a.sidebar-link').map((link) => link.text())
    expect(links).toEqual([
      'Repos',
      'Git',
      'Pull Requests',
      'Work',
      'General',
      'Git',
      'Tools',
      'Renaming rules',
      'Tags',
      'View',
      'Theme',
      'Updates',
      'Import/Export',
      'About'
    ])
    expect(wrapper.find('a[href="/git/pull-requests/p1"] svg').exists()).toBe(true)
    expect(wrapper.find('a[href="/git/pull-requests/p1"]').text()).toBe('Work')
    // A profile logged out has no page.
    expect(wrapper.find('a[href="/git/pull-requests/p2"]').exists()).toBe(false)
    expect(wrapper.find('a.sidebar-child').classes()).toContain('sidebar-link--active')
  })

  it('folds the Settings submenu by default and unfolds it with a click on Settings', async () => {
    const wrapper = await sidebarAt('/repos')
    const toggle = wrapper.find('.sidebar-toggle')
    const menu = (): ReturnType<typeof wrapper.find> => wrapper.find('#sidebar-settings-menu')
    expect(toggle.attributes('aria-expanded')).toBe('false')
    expect(shown(menu())).toBe(false)

    await toggle.trigger('click')
    expect(toggle.attributes('aria-expanded')).toBe('true')
    expect(shown(menu())).toBe(true)
    expect(
      menu()
        .findAll('a')
        .map((a) => a.attributes('href'))
    ).toEqual([
      '/settings/general',
      '/settings/git',
      '/settings/tools',
      '/settings/renaming-rules',
      '/settings/tags',
      '/settings/view',
      '/settings/theme',
      '/settings/updates',
      '/settings/import-export'
    ])

    await toggle.trigger('click')
    expect(shown(menu())).toBe(false)
  })

  it('unfolds the submenu on a Settings page and highlights its section', async () => {
    const wrapper = await sidebarAt('/repos')
    await wrapper.find('.sidebar-toggle').trigger('click')
    await wrapper.find('.sidebar-toggle').trigger('click')
    expect(shown(wrapper.find('#sidebar-settings-menu'))).toBe(false)

    const opened = await sidebarAt('/settings/renaming-rules')
    expect(shown(opened.find('#sidebar-settings-menu'))).toBe(true)
    expect(opened.find('a[href="/settings/renaming-rules"]').classes()).toContain(
      'sidebar-link--active'
    )
    expect(opened.find('a[href="/settings/general"]').classes()).not.toContain(
      'sidebar-link--active'
    )
    expect(opened.find('.sidebar-toggle').classes()).not.toContain('sidebar-link--active')

    await opened.find('.sidebar-toggle').trigger('click')
    expect(opened.find('.sidebar-toggle').classes()).toContain('sidebar-link--active')
  })

  it('highlights General on /settings', async () => {
    const wrapper = await sidebarAt('/settings')
    expect(wrapper.find('a[href="/settings/general"]').classes()).toContain('sidebar-link--active')
  })
})
