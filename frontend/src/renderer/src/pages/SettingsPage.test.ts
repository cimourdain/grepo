import { flushPromises, mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'

import SettingsPage from './SettingsPage.vue'

/** Installs an API double answering what the Settings tabs read on opening. */
function installApi(): void {
  const answers: Record<string, unknown> = {
    getSettings: {
      configPath: '/c',
      defaultConfigPath: '/c',
      localReposPaths: ['/a'],
      defaultLocalReposPath: '/a',
      expandedLocalReposPaths: ['/a'],
      colorTheme: 'catppuccin-mocha'
    },
    listGitProfiles: [],
    getRepoRules: { namingRules: [], branchRules: [], tagRules: [], tagStyles: {} },
    getRepoViews: {
      views: [{ id: 'd', name: 'D', fontSize: 16, minItemWidth: 300 }],
      defaultId: 'd'
    },
    listPresets: []
  }
  ;(window as unknown as { api: unknown }).api = new Proxy(
    {},
    { get: (_target, name: string) => vi.fn().mockResolvedValue(answers[name]) }
  )
}

describe('SettingsPage', () => {
  it('shows the section the address names, General without one, with tabs only in Git', async () => {
    installApi()
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: '/settings/:tab?', component: SettingsPage }]
    })
    await router.push('/settings')
    const wrapper = mount(SettingsPage, { global: { plugins: [router] } })
    await flushPromises()
    // The Git section has one tab per profile, none yet.
    expect(wrapper.findAll('.page-tab')).toHaveLength(0)
    expect(wrapper.find('h2').text()).toBe('General')
    const visible = (): string[] =>
      wrapper
        .findAll('.settings-section')
        .filter((section) => !(section.attributes('style') ?? '').includes('display: none'))
        .map((section) => section.text())
    expect(visible()).toHaveLength(1)

    await router.push('/settings/tools')
    expect(wrapper.find('h2').text()).toBe('Tools')
    await router.push('/settings/github')
    expect(wrapper.find('h2').text()).toBe('Git')
    await router.push('/settings/theme')
    expect(wrapper.find('h2').text()).toBe('Theme')
    await router.push('/settings/updates')
    expect(wrapper.find('h2').text()).toBe('Updates')
    await router.push('/settings/import-export')
    expect(wrapper.find('h2').text()).toBe('Import/Export')
    await router.push('/settings/unknown')
    expect(wrapper.find('h2').text()).toBe('General')
  })

  it('has no application name and version footer (they are on the About page)', async () => {
    installApi()
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: '/settings/:tab?', component: SettingsPage }]
    })
    await router.push('/settings')
    const wrapper = mount(SettingsPage, { global: { plugins: [router] } })
    await flushPromises()
    expect(wrapper.text()).not.toContain(`Grepo ${__APP_VERSION__}`)
    expect(wrapper.find('.settings-version').exists()).toBe(false)
  })

  it('explains the naming rules as the displayed repository name, not as a "clean name"', async () => {
    installApi()
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: '/settings/:tab?', component: SettingsPage }]
    })
    await router.push('/settings/rules')
    const wrapper = mount(SettingsPage, { global: { plugins: [router] } })
    await flushPromises()
    const section = wrapper.find('section[aria-label="Naming rules"]')
    expect(section.text()).toContain('repository name displayed in the repositories page')
    expect(section.text().toLowerCase()).not.toContain('clean name')
  })
})
