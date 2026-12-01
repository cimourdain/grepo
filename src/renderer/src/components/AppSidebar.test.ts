import { flushPromises, mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'

import AppSidebar from './AppSidebar.vue'

/** Mounts the sidebar at an address. */
async function sidebarAt(path: string, loggedIn = false): Promise<ReturnType<typeof mount>> {
  ;(window as unknown as { api: unknown }).api = {
    getGithubLogin: async () => ({ loggedIn })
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

describe('AppSidebar', () => {
  it('lists Repos, then Settings and About at the bottom, About after Settings', async () => {
    const wrapper = await sidebarAt('/repos')
    const links = wrapper.findAll('a.sidebar-link').map((link) => link.text())
    expect(links).toEqual(['Repos', 'Settings', 'About'])
    expect(
      wrapper
        .find('.sidebar-bottom')
        .findAll('a')
        .map((a) => a.attributes('href'))
    ).toEqual(['/settings', '/about'])
    expect(wrapper.find('a[href="/about"] svg').exists()).toBe(true)
  })

  it('highlights the current entry', async () => {
    const wrapper = await sidebarAt('/about')
    expect(wrapper.find('a[href="/about"]').classes()).toContain('sidebar-link--active')
    expect(wrapper.find('a[href="/settings"]').classes()).not.toContain('sidebar-link--active')
  })

  it('shows the Github entry and its Pull Requests page only while logged in', async () => {
    const out = await sidebarAt('/repos')
    expect(out.find('a[href="/github/pull-requests"]').exists()).toBe(false)

    const wrapper = await sidebarAt('/github/pull-requests', true)
    const links = wrapper.findAll('a.sidebar-link').map((link) => link.text())
    expect(links).toEqual(['Repos', 'Github', 'Pull Requests', 'Settings', 'About'])
    expect(wrapper.find('a[href="/github/pull-requests"] svg').exists()).toBe(true)
    expect(wrapper.find('a.sidebar-child').classes()).toContain('sidebar-link--active')
  })
})
