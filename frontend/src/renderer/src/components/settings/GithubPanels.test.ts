import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import GithubOrgsPanel from './GithubOrgsPanel.vue'
import GithubPullRequestsPanel from './GithubPullRequestsPanel.vue'
import GithubReposPanel from './GithubReposPanel.vue'

const api = {
  getGitOrgs: vi.fn(),
  inspectGitOrgs: vi.fn(),
  setGitSelection: vi.fn(),
  getGitRepositories: vi.fn(),
  inspectGitRepositories: vi.fn(),
  cloneGitRepository: vi.fn(),
  getSettings: vi.fn(),
  getPullRequestSettings: vi.fn(),
  savePullRequestSettings: vi.fn(),
  refreshPullRequests: vi.fn()
}

const inspection = {
  orgs: [
    {
      login: 'example',
      teams: [
        { slug: 'web', name: 'Web' },
        { slug: 'api', name: 'API' }
      ]
    }
  ],
  inspectedAt: '2026-01-01T00:00:00Z'
}

beforeEach(() => {
  vi.clearAllMocks()
  api.getSettings.mockResolvedValue({ localReposPaths: ['/home/me/code', '/srv/code'] })
  api.getGitRepositories.mockResolvedValue({ success: true, repositories: [], inspectedAt: '' })
  api.setGitSelection.mockResolvedValue({ success: true })
  ;(window as unknown as { api: unknown }).api = api
})

describe('GithubOrgsPanel', () => {
  it('shows orgs and teams as checkboxes, and saves what is disabled', async () => {
    api.getGitOrgs.mockResolvedValue({
      success: true,
      view: {
        inspection,
        selection: { disabledOrgs: [], disabledTeams: [], includePersonal: true }
      }
    })
    const wrapper = mount(GithubOrgsPanel, { props: { profile: 'p1' } })
    await flushPromises()
    const boxes = wrapper.findAll('input[type="checkbox"]')
    // The personal repositories, then the organizations and their teams.
    expect(boxes).toHaveLength(4)
    expect(boxes.every((box) => (box.element as HTMLInputElement).checked)).toBe(true)

    await wrapper.find('input[aria-label="Enable the team example/api"]').setValue(false)
    expect(api.setGitSelection).toHaveBeenLastCalledWith('p1', {
      disabledOrgs: [],
      disabledTeams: ['example/api'],
      includePersonal: true
    })
    expect(wrapper.emitted('change')).toHaveLength(1)
    // What crosses the IPC boundary must be structured-cloneable (no reactive proxy).
    expect(() => structuredClone(api.setGitSelection.mock.calls[0]![1])).not.toThrow()

    await wrapper.find('input[aria-label="Enable the organization example"]').setValue(false)
    expect(api.setGitSelection).toHaveBeenLastCalledWith('p1', {
      disabledOrgs: ['example'],
      disabledTeams: ['example/api'],
      includePersonal: true
    })
    // The teams of a disabled organization can't be toggled.
    expect(
      wrapper.find('input[aria-label="Enable the team example/web"]').attributes('disabled')
    ).toBeDefined()
  })

  it('includes the personal repositories by default, and saves leaving them out', async () => {
    api.getGitOrgs.mockResolvedValue({
      success: true,
      view: {
        inspection,
        selection: { disabledOrgs: [], disabledTeams: [], includePersonal: true }
      }
    })
    const wrapper = mount(GithubOrgsPanel, { props: { profile: 'p1' } })
    await flushPromises()
    const box = wrapper.find('input[aria-label="Include my personal repositories"]')
    expect((box.element as HTMLInputElement).checked).toBe(true)

    await box.setValue(false)
    expect(api.setGitSelection).toHaveBeenLastCalledWith('p1', {
      disabledOrgs: [],
      disabledTeams: [],
      includePersonal: false
    })
    await box.setValue(true)
    expect(api.setGitSelection).toHaveBeenLastCalledWith('p1', {
      disabledOrgs: [],
      disabledTeams: [],
      includePersonal: true
    })
  })

  it('inspects the account by itself the first time, and says why it failed', async () => {
    api.getGitOrgs.mockResolvedValue({
      success: true,
      view: {
        inspection: null,
        selection: { disabledOrgs: [], disabledTeams: [], includePersonal: true }
      }
    })
    api.inspectGitOrgs.mockResolvedValue({
      success: false,
      message: 'GitHub refused the token.'
    })
    const wrapper = mount(GithubOrgsPanel, { props: { profile: 'p1' } })
    await flushPromises()
    expect(api.inspectGitOrgs).toHaveBeenCalledOnce()
    expect(wrapper.find('[role="alert"]').text()).toBe('GitHub refused the token.')
  })
})

describe('GithubReposPanel', () => {
  const repositories = [
    {
      org: 'example',
      name: 'api',
      fullName: 'example/api',
      htmlUrl: 'https://github.com/example/api',
      teams: ['example/web'],
      status: 'cloned',
      localPath: '/home/me/code/api'
    },
    {
      org: 'example',
      name: 'site',
      fullName: 'example/site',
      htmlUrl: 'https://github.com/example/site',
      teams: ['example/web'],
      status: 'missing',
      localPath: ''
    }
  ]

  it('lists the repositories as cloned or missing, with a Clone button for missing ones', async () => {
    api.inspectGitRepositories.mockResolvedValue({
      success: true,
      repositories: structuredClone(repositories),
      inspectedAt: ''
    })
    const wrapper = mount(GithubReposPanel, { props: { profile: 'p1' } })
    await flushPromises()
    await wrapper.find('.github-repos-actions button').trigger('click')
    await flushPromises()
    const rows = wrapper.findAll('.remote')
    expect(rows.map((row) => row.find('.remote-status').text())).toEqual(['cloned', 'missing'])
    expect(rows[0]!.find('.remote-clone').exists()).toBe(false)
    expect(rows[0]!.text()).toContain('/home/me/code/api')
    expect(rows[1]!.find('.remote-clone').exists()).toBe(true)
    expect(wrapper.text()).toContain('2 found · 1 missing')
  })

  it('labels a personal repository, which no team owns, as personal', async () => {
    api.inspectGitRepositories.mockResolvedValue({
      success: true,
      repositories: [{ ...repositories[1]!, org: 'alice', fullName: 'alice/notes', teams: [] }],
      inspectedAt: ''
    })
    const wrapper = mount(GithubReposPanel, { props: { profile: 'p1' } })
    await flushPromises()
    await wrapper.find('.github-repos-actions button').trigger('click')
    await flushPromises()
    expect(wrapper.find('.remote-teams').text()).toBe('personal')
  })

  it('has a clone folder for each missing repository, and clones into the chosen one', async () => {
    const two = structuredClone(repositories)
    two.push({ ...two[1]!, name: 'web', fullName: 'example/web' })
    api.inspectGitRepositories.mockResolvedValue({
      success: true,
      repositories: two,
      inspectedAt: ''
    })
    api.cloneGitRepository.mockResolvedValue({ success: true, path: '/srv/code/site' })
    const wrapper = mount(GithubReposPanel, { props: { profile: 'p1' } })
    await flushPromises()
    await wrapper.find('.github-repos-actions button').trigger('click')
    await flushPromises()
    const siteField = wrapper.find('input[aria-label="Clone example/site into"]')
    expect(siteField.attributes('placeholder')).toBe('/home/me/code')
    expect(wrapper.find('input[aria-label="Clone example/api into"]').exists()).toBe(false) // cloned
    expect(wrapper.findAll('#github-clone-paths option').map((o) => o.attributes('value'))).toEqual(
      ['/home/me/code', '/srv/code']
    )
    await siteField.setValue('/srv/code')
    await wrapper.find('button[aria-label="Clone example/site"]').trigger('click')
    await flushPromises()
    expect(api.cloneGitRepository).toHaveBeenCalledWith('p1', 'example', 'site', '/srv/code')
    expect(wrapper.findAll('.remote')[1]!.find('.remote-status').text()).toBe('cloned')
    expect(wrapper.findAll('.remote')[1]!.text()).toContain('/srv/code/site')

    // Another repository has its own folder: empty means the default.
    await wrapper.find('button[aria-label="Clone example/web"]').trigger('click')
    await flushPromises()
    expect(api.cloneGitRepository).toHaveBeenLastCalledWith('p1', 'example', 'web', '')
  })

  it('shows the saved result of the last inspection when it opens, without asking GitHub', async () => {
    api.getGitRepositories.mockResolvedValue({
      success: true,
      repositories: structuredClone(repositories),
      inspectedAt: '2026-01-01T10:00:00Z'
    })
    const wrapper = mount(GithubReposPanel, { props: { profile: 'p1' } })
    await flushPromises()
    expect(wrapper.findAll('.remote')).toHaveLength(2)
    expect(wrapper.text()).toContain('2 found · 1 missing · inspected')
    expect(api.inspectGitRepositories).not.toHaveBeenCalled()
  })

  it('shows a clone failure under the repository', async () => {
    api.inspectGitRepositories.mockResolvedValue({
      success: true,
      repositories: structuredClone(repositories),
      inspectedAt: ''
    })
    api.cloneGitRepository.mockResolvedValue({ success: false, message: 'Permission denied.' })
    const wrapper = mount(GithubReposPanel, { props: { profile: 'p1' } })
    await flushPromises()
    await wrapper.find('.github-repos-actions button').trigger('click')
    await flushPromises()
    await wrapper.find('button[aria-label="Clone example/site"]').trigger('click')
    await flushPromises()
    expect(wrapper.find('.remote-error').text()).toBe('Permission denied.')
    expect(wrapper.findAll('.remote')[1]!.find('.remote-status').text()).toBe('missing')
  })

  it('says why an inspection failed', async () => {
    api.inspectGitRepositories.mockResolvedValue({
      success: false,
      message: 'No team is enabled.'
    })
    const wrapper = mount(GithubReposPanel, { props: { profile: 'p1' } })
    await flushPromises()
    await wrapper.find('.github-repos-actions button').trigger('click')
    await flushPromises()
    expect(wrapper.find('[role="alert"]').text()).toBe('No team is enabled.')
  })
})

describe('GithubOrgsPanel SSO', () => {
  it('warns when GitHub hid the teams of an organization for lack of SSO authorization', async () => {
    api.getGitOrgs.mockResolvedValue({
      success: true,
      view: {
        inspection: {
          orgs: [{ login: 'example', teams: [] }],
          inspectedAt: '',
          ssoRequired: ['example']
        },
        selection: { disabledOrgs: [], disabledTeams: [], includePersonal: true }
      }
    })
    const wrapper = mount(GithubOrgsPanel, { props: { profile: 'p1' } })
    await flushPromises()
    expect(wrapper.find('.sso-warning').text()).toMatch(
      /example.*SAML single sign-on.*Configure SSO/s
    )
    expect(wrapper.find('.org-no-teams').text()).toMatch(/Teams hidden/)
  })
})

describe('GithubPullRequestsPanel', () => {
  const status = { lastRefreshedAt: '', total: 0, error: '', running: false }

  beforeEach(() => {
    vi.useRealTimers()
    api.getPullRequestSettings.mockResolvedValue({
      settings: { query: 'is:pr author:@me', refreshMinutes: null },
      status
    })
    api.savePullRequestSettings.mockResolvedValue({ success: true })
    api.refreshPullRequests.mockResolvedValue({
      ...status,
      lastRefreshedAt: '2026-01-01T10:00:00Z',
      total: 3
    })
  })

  it('shows the saved query and an empty frequency, and force refreshes', async () => {
    const wrapper = mount(GithubPullRequestsPanel, { props: { profile: 'p1' } })
    await flushPromises()
    expect(
      (wrapper.find('input[aria-label="Background fetch query"]').element as HTMLInputElement).value
    ).toBe('is:pr author:@me')
    expect(
      (wrapper.find('input[aria-label="Auto Refresh frequency"]').element as HTMLInputElement).value
    ).toBe('')
    expect(wrapper.text()).toContain('No fetch yet.')

    await wrapper.find('button.settings-button').trigger('click')
    await flushPromises()
    expect(api.refreshPullRequests).toHaveBeenCalledTimes(1)
    expect(wrapper.text()).toContain('3 pull requests')
  })

  it('saves a valid frequency by itself, and not an invalid one', async () => {
    vi.useFakeTimers()
    const wrapper = mount(GithubPullRequestsPanel, { props: { profile: 'p1' } })
    await flushPromises()
    await wrapper.find('input[aria-label="Auto Refresh frequency"]').setValue('15')
    await vi.advanceTimersByTimeAsync(2000)
    expect(api.savePullRequestSettings).toHaveBeenCalledWith('p1', {
      query: 'is:pr author:@me',
      refreshMinutes: 15
    })

    api.savePullRequestSettings.mockClear()
    await wrapper.find('input[aria-label="Auto Refresh frequency"]').setValue('0')
    await vi.advanceTimersByTimeAsync(2000)
    expect(api.savePullRequestSettings).not.toHaveBeenCalled()
    expect(wrapper.text()).toContain('Not saved yet')
  })

  it('says why a fetch failed', async () => {
    api.refreshPullRequests.mockResolvedValue({ ...status, error: 'GitHub refused the token.' })
    const wrapper = mount(GithubPullRequestsPanel, { props: { profile: 'p1' } })
    await flushPromises()
    await wrapper.find('button.settings-button').trigger('click')
    await flushPromises()
    expect(wrapper.find('[role="alert"]').text()).toBe('GitHub refused the token.')
  })
})
