import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'

import type { Repository } from '../../../shared/repository'
import RepositoryCard from './RepositoryCard.vue'

const repository: Repository = {
  folderName: 'api',
  cleanName: 'Api',
  cleanParts: [{ type: 'text', text: 'Api' }],
  branch: null,
  branchParts: [],
  pullRequests: [],
  tags: [],
  realName: 'example/api',
  path: '/w/api',
  remoteUrl: null,
  github: { host: 'github.com', org: 'example', name: 'api' },
  hasCircleci: false
}

/** Mounts the card. */
function card(props: Record<string, unknown> = {}): ReturnType<typeof mount> {
  return mount(RepositoryCard, { props: { repository, selected: false, ...props } })
}

describe('RepositoryCard pull requests', () => {
  it('has no pull requests button when logged out, without a GitHub remote, or with buttons hidden', () => {
    expect(card().find('.repository-card-action--pull-requests').exists()).toBe(false)
    expect(
      card({ githubLoggedIn: true, repository: { ...repository, github: null } })
        .find('.repository-card-action--pull-requests')
        .exists()
    ).toBe(false)
    expect(
      card({
        githubLoggedIn: true,
        attributes: { org: true, name: true, branch: false, tags: true, buttons: false }
      })
        .find('.repository-card-action--pull-requests')
        .exists()
    ).toBe(false)
  })

  it('lists the saved pull requests as links, then hides them on a second click', async () => {
    const wrapper = card({
      githubLoggedIn: true,
      repository: {
        ...repository,
        pullRequests: [
          { number: 7, title: 'Fix it', url: 'https://github.com/example/api/pull/7', draft: true },
          { number: 3, title: 'Add it', url: 'https://github.com/example/api/pull/3', draft: false }
        ]
      }
    })
    const button = wrapper.find('.repository-card-action--pull-requests')
    expect(button.attributes('aria-label')).toBe('Pull requests')
    expect(button.find('svg').exists()).toBe(true)
    await button.trigger('click')
    const links = wrapper.findAll('.repository-card-pr-list a')
    expect(links.map((link) => link.attributes('href'))).toEqual([
      'https://github.com/example/api/pull/7',
      'https://github.com/example/api/pull/3'
    ])
    expect(links[0]!.text()).toBe('#7 Fix it')
    expect(links[0]!.attributes('target')).toBe('_blank')
    expect(wrapper.find('.repository-card-pr-draft').text()).toBe('draft')

    await button.trigger('click')
    expect(wrapper.find('.repository-card-pull-requests').exists()).toBe(false)
  })

  it('shows the path without the local repositories path', () => {
    const wrapper = card({
      repository: { ...repository, path: '/w/team/api' },
      basePaths: ['/w']
    })
    expect(wrapper.find('.repository-card-path').text()).toBe('team/api')
    expect(wrapper.find('.repository-card-path').attributes('title')).toBe('/w/team/api')
    expect(card().find('.repository-card-path').text()).toBe('/w/api')
  })

  it('shows the pull request count as a tag, and says when there is none', async () => {
    const withTwo = card({
      repository: {
        ...repository,
        tags: ['backend'],
        pullRequests: [
          { number: 1, title: 'a', url: 'https://github.com/x/y/pull/1', draft: false },
          { number: 2, title: 'b', url: 'https://github.com/x/y/pull/2', draft: false }
        ]
      }
    })
    expect(withTwo.findAll('.repository-card-tag').map((tag) => tag.text())).toEqual([
      '2 PRs',
      'backend'
    ])
    expect(card().find('.repository-card-tags').exists()).toBe(false)

    const wrapper = card({ githubLoggedIn: true })
    await wrapper.find('.repository-card-action--pull-requests').trigger('click')
    expect(wrapper.find('.repository-card-pr-message').text()).toContain('No pull request')
  })
})
