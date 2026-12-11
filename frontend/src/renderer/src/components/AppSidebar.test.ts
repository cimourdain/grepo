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
    getGithubLogin: async () => ({ loggedIn }),
    ...updates
  }
  const stub = { template: '<div />' }
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/repos', name: 'repos', component: stub },
      { path: '/settings/:tab?', name: 'settings', component: stub },
      { path: '/about', name: 'about', component: stub },
      { path: '/github/pull-requests', name: 'github-pull-requests', component: stub }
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
      'Rules',
      'View',
      'Theme',
      'Import/Export',
      'About'
    ])
    expect(wrapper.find('.sidebar-bottom button').text()).toBe('Settings')
    expect(wrapper.find('.sidebar-bottom a[href="/about"]').exists()).toBe(true)
    expect(wrapper.find('a[href="/about"] svg').exists()).toBe(true)
  })

  it('tags About with "update" while a newer release is known', async () => {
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
    expect(wrapper.find('a[href="/about"] .sidebar-tag').text()).toBe('update')

    change(null)
    await flushPromises()
    expect(wrapper.find('.sidebar-tag').exists()).toBe(false)
  })

  it('highlights the current entry', async () => {
    const wrapper = await sidebarAt('/about')
    expect(wrapper.find('a[href="/about"]').classes()).toContain('sidebar-link--active')
    expect(wrapper.find('.sidebar-toggle').classes()).not.toContain('sidebar-link--active')
  })

  it('shows the Github entry and its Pull Requests page only while logged in', async () => {
    const out = await sidebarAt('/repos')
    expect(out.find('a[href="/github/pull-requests"]').exists()).toBe(false)

    const wrapper = await sidebarAt('/github/pull-requests', true)
    const links = wrapper.findAll('a.sidebar-link').map((link) => link.text())
    expect(links.filter((link) => link !== 'Github')).toEqual([
      'Repos',
      'Pull Requests',
      'General',
      'Git',
      'Tools',
      'Rules',
      'View',
      'Theme',
      'Import/Export',
      'About'
    ])
    expect(wrapper.find('a[href="/github/pull-requests"] svg').exists()).toBe(true)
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
      '/settings/rules',
      '/settings/view',
      '/settings/theme',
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

    const opened = await sidebarAt('/settings/rules')
    expect(shown(opened.find('#sidebar-settings-menu'))).toBe(true)
    expect(opened.find('a[href="/settings/rules"]').classes()).toContain('sidebar-link--active')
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
