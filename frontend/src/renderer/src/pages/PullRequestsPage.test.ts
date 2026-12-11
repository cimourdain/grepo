import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { reactive } from 'vue'

import { DEFAULT_PULL_REQUESTS_QUERY } from '../../../shared/github-pull-requests'
import PullRequestsPage from './PullRequestsPage.vue'

const route = reactive<{ params: Record<string, string | undefined> }>({ params: {} })
vi.mock('vue-router', () => ({ useRoute: () => route }))

const profile = (id: string, service: string, loggedIn = true): Record<string, unknown> => ({
  id,
  service,
  name: `${service} ${id}`,
  host: `${service}.com`,
  login: loggedIn ? { loggedIn: true, login: 'me' } : { loggedIn: false }
})

const api = {
  listGitProfiles: vi.fn(),
  getRepositories: vi.fn(),
  getRepoRules: vi.fn(),
  getSavedPullRequests: vi.fn(),
  searchPullRequests: vi.fn(),
  runRepositoryAction: vi.fn(),
  getTools: vi.fn()
}

const pullRequest = (name: string, number: number): Record<string, unknown> => ({
  number,
  title: `Title ${number}`,
  url: `https://github.com/example/${name}/pull/${number}`,
  author: 'alice',
  nameParts: [{ type: 'text', text: name === 'api' ? 'Shop Api' : name }],
  tags: name === 'api' ? ['backend'] : [],
  status: 'success',
  draft: false,
  org: 'example',
  name,
  repositoryUrl: `https://github.com/example/${name}`
})

beforeEach(() => {
  vi.clearAllMocks()
  route.params = {}
  api.listGitProfiles.mockResolvedValue([profile('p1', 'github')])
  api.getRepositories.mockResolvedValue({
    repositories: [
      { path: '/w/api', github: { org: 'Example', name: 'api' }, hasCircleci: true },
      { path: '/w/web', github: { org: 'example', name: 'web' }, hasCircleci: false }
    ]
  })
  api.getRepoRules.mockResolvedValue({ tagStyles: { backend: { background: '#336699' } } })
  api.getSavedPullRequests.mockResolvedValue({
    query: 'is:pr saved',
    searchedAt: '2026-01-01T10:00:00Z',
    total: 3,
    pullRequests: [pullRequest('api', 1), pullRequest('web', 2), pullRequest('other', 3)]
  })
  api.searchPullRequests.mockResolvedValue({
    success: true,
    total: 3,
    pullRequests: [pullRequest('api', 1), pullRequest('web', 2), pullRequest('other', 3)]
  })
  api.runRepositoryAction.mockResolvedValue([
    { action: 'vscode', repository: 'api', status: 'done', message: '' }
  ])
  ;(window as unknown as { api: unknown }).api = api
})

describe('PullRequestsPage', () => {
  it('opens on the saved pull requests of a GitHub profile, then searches on demand', async () => {
    route.params = { profile: 'p1' }
    const wrapper = mount(PullRequestsPage)
    await flushPromises()
    expect(api.searchPullRequests).not.toHaveBeenCalled()
    expect(wrapper.text()).toContain('Saved result of')
    expect(wrapper.findAll('.pull-request')).toHaveLength(3)
    expect(
      (wrapper.find('input[aria-label="Search query"]').element as HTMLInputElement).value
    ).toBe('is:pr saved')

    api.searchPullRequests.mockResolvedValueOnce({
      success: true,
      total: 1,
      pullRequests: [pullRequest('api', 9)]
    })
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(api.searchPullRequests).toHaveBeenCalledWith('p1', 'is:pr saved')
    expect(wrapper.findAll('.pull-request')).toHaveLength(1)
    expect(wrapper.text()).toContain('1 pull request found')

    await wrapper.findAll('.pull-requests-search button')[1]!.trigger('click')
    await flushPromises()
    expect(api.searchPullRequests).toHaveBeenLastCalledWith('p1', DEFAULT_PULL_REQUESTS_QUERY)
  })

  it('lists the saved pull requests with their links', async () => {
    const wrapper = mount(PullRequestsPage)
    await flushPromises()
    const items = wrapper.findAll('.pull-request')
    expect(items).toHaveLength(3)
    const title = items[0]!.find('a.pull-request-title')
    expect(title.text()).toBe('Title 1')
    expect(title.attributes('href')).toBe('https://github.com/example/api/pull/1')
    expect(items[0]!.find('.pull-request-number + .pull-request-author').text()).toBe('alice')
    expect(items[0]!.text()).toContain('Success')
    expect(items[0]!.find('.pull-request-title + .pull-request-number').text()).toBe('#1')
    expect(items[0]!.find('a.pull-request-repository').text()).toBe('Shop Api')
    expect(items[0]!.find('.pull-request-tag').text()).toBe('backend')
    expect(items[0]!.find('.pull-request-tag').attributes('style')).toContain('#336699')
    expect(items[0]!.find('a.pull-request-repository').attributes('href')).toBe(
      'https://github.com/example/api'
    )
  })

  it('offers Circleci and VSCode for a local repository only, and runs them', async () => {
    const wrapper = mount(PullRequestsPage)
    await flushPromises()
    const items = wrapper.findAll('.pull-request')
    const labels = (index: number): Array<string | undefined> =>
      items[index]!.findAll('button').map((b) => b.attributes('aria-label'))
    expect(labels(0)).toEqual(['Circleci', 'VS Code'])
    expect(labels(1)).toEqual(['VS Code'])
    expect(items[0]!.findAll('button svg')).toHaveLength(2)
    expect(items[2]!.findAll('button')).toHaveLength(0)

    await items[0]!.findAll('button')[1]!.trigger('click')
    await flushPromises()
    expect(api.runRepositoryAction).toHaveBeenCalledWith('vscode', ['/w/api'])
    expect(wrapper.text()).toContain('VS Code done.')
  })

  it('offers a button per enabled tool, VS Code disabled or not', async () => {
    api.getTools.mockResolvedValue({
      vscode: { enabled: false, workspaceMode: 'multiple' },
      custom: [{ id: 'z', name: 'Zed', icon: '', command: 'zed {path}' }]
    })
    const wrapper = mount(PullRequestsPage)
    await flushPromises()
    const buttons = wrapper.findAll('.pull-request')[1]!.findAll('button')
    expect(buttons.map((b) => b.attributes('aria-label'))).toEqual(['Zed'])
    await buttons[0]!.trigger('click')
    await flushPromises()
    expect(api.runRepositoryAction).toHaveBeenCalledWith('tool:z', ['/w/web'])
    expect(wrapper.text()).toContain('Zed done.')
    api.getTools.mockResolvedValue(undefined)
  })

  it('searches the query typed, and says why a search failed', async () => {
    route.params = { profile: 'p1' }
    const wrapper = mount(PullRequestsPage)
    await flushPromises()
    api.searchPullRequests.mockResolvedValueOnce({ success: false, message: 'GitHub refused it.' })
    await wrapper.find('input[aria-label="Search query"]').setValue('is:pr author:@me')
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(api.searchPullRequests).toHaveBeenLastCalledWith('p1', 'is:pr author:@me')
    expect(wrapper.find('[role="alert"]').text()).toBe('GitHub refused it.')
    expect(wrapper.findAll('.pull-request')).toHaveLength(0)
  })

  it('asks to log in without searching when logged out', async () => {
    api.listGitProfiles.mockResolvedValue([profile('p1', 'github', false)])
    const wrapper = mount(PullRequestsPage)
    await flushPromises()
    expect(api.searchPullRequests).not.toHaveBeenCalled()
    expect(wrapper.find('[role="alert"]').text()).toContain('Log in to a git service')
  })

  it('merges every profile without a search form on the all page', async () => {
    const wrapper = mount(PullRequestsPage)
    await flushPromises()
    expect(api.getSavedPullRequests).toHaveBeenCalledWith(null)
    expect(wrapper.find('input[aria-label="Search query"]').exists()).toBe(false)
  })

  it('has no search form for a GitLab profile, only a note', async () => {
    api.listGitProfiles.mockResolvedValue([profile('g1', 'gitlab')])
    route.params = { profile: 'g1' }
    const wrapper = mount(PullRequestsPage)
    await flushPromises()
    expect(wrapper.find('input[aria-label="Search query"]').exists()).toBe(false)
    expect(wrapper.text()).toContain('future improvement')
  })
})
