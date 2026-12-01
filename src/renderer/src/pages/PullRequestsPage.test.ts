import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { DEFAULT_PULL_REQUESTS_QUERY } from '../../../shared/github-pull-requests'
import PullRequestsPage from './PullRequestsPage.vue'

const api = {
  getGithubLogin: vi.fn(),
  getRepositories: vi.fn(),
  searchPullRequests: vi.fn(),
  runRepositoryAction: vi.fn()
}

const pullRequest = (name: string, number: number): Record<string, unknown> => ({
  number,
  title: `Title ${number}`,
  url: `https://github.com/example/${name}/pull/${number}`,
  author: 'alice',
  status: 'success',
  draft: false,
  org: 'example',
  name,
  repositoryUrl: `https://github.com/example/${name}`
})

beforeEach(() => {
  vi.clearAllMocks()
  api.getGithubLogin.mockResolvedValue({ loggedIn: true, login: 'me' })
  api.getRepositories.mockResolvedValue({
    repositories: [
      { path: '/w/api', github: { org: 'Example', name: 'api' }, hasCircleci: true },
      { path: '/w/web', github: { org: 'example', name: 'web' }, hasCircleci: false }
    ]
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
  it('searches with the default query and lists the pull requests with their links', async () => {
    const wrapper = mount(PullRequestsPage)
    await flushPromises()
    expect(api.searchPullRequests).toHaveBeenCalledWith(DEFAULT_PULL_REQUESTS_QUERY)
    const items = wrapper.findAll('.pull-request')
    expect(items).toHaveLength(3)
    const title = items[0]!.find('a.pull-request-title')
    expect(title.text()).toBe('Title 1')
    expect(title.attributes('href')).toBe('https://github.com/example/api/pull/1')
    expect(items[0]!.text()).toContain('alice')
    expect(items[0]!.text()).toContain('Success')
    expect(items[0]!.find('a.pull-request-repository').attributes('href')).toBe(
      'https://github.com/example/api'
    )
  })

  it('offers Circleci and VSCode for a local repository only, and runs them', async () => {
    const wrapper = mount(PullRequestsPage)
    await flushPromises()
    const items = wrapper.findAll('.pull-request')
    expect(items[0]!.findAll('button').map((b) => b.text())).toEqual(['Circleci', 'VSCode'])
    expect(items[1]!.findAll('button').map((b) => b.text())).toEqual(['VSCode'])
    expect(items[2]!.findAll('button')).toHaveLength(0)

    await items[0]!.findAll('button')[1]!.trigger('click')
    await flushPromises()
    expect(api.runRepositoryAction).toHaveBeenCalledWith('vscode', ['/w/api'])
    expect(wrapper.text()).toContain('VSCode done.')
  })

  it('searches the query typed, and says why a search failed', async () => {
    const wrapper = mount(PullRequestsPage)
    await flushPromises()
    api.searchPullRequests.mockResolvedValueOnce({ success: false, message: 'GitHub refused it.' })
    await wrapper.find('input[aria-label="Search query"]').setValue('is:pr author:@me')
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(api.searchPullRequests).toHaveBeenLastCalledWith('is:pr author:@me')
    expect(wrapper.find('[role="alert"]').text()).toBe('GitHub refused it.')
    expect(wrapper.findAll('.pull-request')).toHaveLength(0)
  })

  it('asks to log in without searching when logged out', async () => {
    api.getGithubLogin.mockResolvedValue({ loggedIn: false })
    const wrapper = mount(PullRequestsPage)
    await flushPromises()
    expect(api.searchPullRequests).not.toHaveBeenCalled()
    expect(wrapper.find('[role="alert"]').text()).toContain('Log in to GitHub')
  })
})
