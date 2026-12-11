import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { profiles } from '../../git/profiles-client'
import GitSettings from './GitSettings.vue'

const api = {
  listGitProfiles: vi.fn(),
  addGitProfile: vi.fn(),
  deleteGitProfile: vi.fn(),
  getGitLogin: vi.fn(),
  loginToGit: vi.fn(),
  logoutFromGit: vi.fn(),
  getGitOrgs: vi.fn(),
  getGitRepositories: vi.fn(),
  getPullRequestSettings: vi.fn()
}

const gitlab = {
  id: 'p2',
  service: 'gitlab',
  name: 'Lab',
  host: 'gitlab.com',
  login: { loggedIn: false }
}

beforeEach(() => {
  vi.clearAllMocks()
  profiles.value = []
  api.listGitProfiles.mockResolvedValue([])
  api.getGitLogin.mockResolvedValue({ loggedIn: false })
  ;(window as unknown as { api: unknown }).api = api
})

describe('GitSettings', () => {
  it('asks for a profile when there is none', async () => {
    const wrapper = mount(GitSettings)
    await flushPromises()
    expect(wrapper.text()).toContain('No git profile yet')
    expect(wrapper.findAll('.page-tab')).toHaveLength(0)
  })

  it('shows the host field only for GitLab and Gitea', async () => {
    const wrapper = mount(GitSettings)
    await flushPromises()
    expect(wrapper.find('input[aria-label="Host"]').exists()).toBe(false)
    await wrapper.find('select[aria-label="Git service"]').setValue('gitea')
    expect(wrapper.find('input[aria-label="Host"]').attributes('placeholder')).toBe('gitea.com')
  })

  it('refuses a profile without a name, without asking the app', async () => {
    const wrapper = mount(GitSettings)
    await flushPromises()
    await wrapper.find('form').trigger('submit')
    expect(wrapper.find('[role="alert"]').exists()).toBe(true)
    expect(api.addGitProfile).not.toHaveBeenCalled()
  })

  it('adds a profile and shows its tab with its name', async () => {
    api.addGitProfile.mockResolvedValue({ success: true, profile: gitlab })
    const wrapper = mount(GitSettings)
    await flushPromises()
    await wrapper.find('select[aria-label="Git service"]').setValue('gitlab')
    await wrapper.find('input[aria-label="Profile name"]').setValue(' Lab ')
    api.listGitProfiles.mockResolvedValue([gitlab])
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(api.addGitProfile).toHaveBeenCalledWith('gitlab', 'Lab', '')
    const tabs = wrapper.findAll('.page-tab')
    expect(tabs).toHaveLength(1)
    expect(tabs[0]!.text()).toBe('Lab')
    expect(tabs[0]!.find('svg').exists()).toBe(true)
  })

  it('says why the app refused a profile', async () => {
    api.addGitProfile.mockResolvedValue({ success: false, message: 'Already used.' })
    const wrapper = mount(GitSettings)
    await flushPromises()
    await wrapper.find('input[aria-label="Profile name"]').setValue('Work')
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(wrapper.find('[role="alert"]').text()).toBe('Already used.')
  })
})
