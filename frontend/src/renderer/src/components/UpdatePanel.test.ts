import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { UpdateCheck } from '../../../shared/app-update'
import UpdatePanel from './UpdatePanel.vue'

const available: UpdateCheck = {
  status: 'available',
  latestVersion: '0.3.0',
  releaseUrl: 'https://github.com/example/app/releases/tag/v0.3.0',
  canInstall: true
}

/** Mounts the panel over a fake API, then checks for updates. */
async function checked(check: UpdateCheck, api: Record<string, unknown> = {}): Promise<VueWrapper> {
  ;(window as unknown as { api: unknown }).api = {
    checkForUpdate: async () => check,
    onUpdateProgress: () => () => {},
    ...api
  }
  const wrapper = mount(UpdatePanel)
  await wrapper.find('button').trigger('click')
  await flushPromises()
  return wrapper
}

afterEach(() => {
  delete (window as unknown as { api?: unknown }).api
})

describe('UpdatePanel', () => {
  it('says when the app is up to date, with no update button', async () => {
    const wrapper = await checked({ status: 'up-to-date', latestVersion: '0.2.0' })
    expect(wrapper.text()).toContain('Grepo is up to date.')
    expect(wrapper.find('.update-install').exists()).toBe(false)
  })

  it('shows why a check failed', async () => {
    const wrapper = await checked({ status: 'error', message: 'Could not check: offline' })
    expect(wrapper.find('[role="alert"]').text()).toBe('Could not check: offline')
  })

  it('installs a new release, showing the progress', async () => {
    let progress: (percent: number) => void = () => {}
    const installUpdate = vi.fn(() => new Promise(() => {}))
    const wrapper = await checked(available, {
      installUpdate,
      onUpdateProgress: (listener: typeof progress) => {
        progress = listener
        return () => {}
      }
    })
    expect(wrapper.text()).toContain('Version 0.3.0 is available.')
    await wrapper.find('.update-install').trigger('click')
    progress(40)
    await flushPromises()
    expect(installUpdate).toHaveBeenCalled()
    expect(wrapper.find('.update-install').text()).toBe('Downloading… 40%')
  })

  it('shows why an update failed and lets it be tried again', async () => {
    const wrapper = await checked(available, {
      installUpdate: async () => ({ success: false, message: 'The update failed: offline' })
    })
    await wrapper.find('.update-install').trigger('click')
    await flushPromises()
    expect(wrapper.find('[role="alert"]').text()).toBe('The update failed: offline')
    expect(wrapper.find('.update-install').attributes('disabled')).toBeUndefined()
  })

  it('links to the release when the build cannot update itself', async () => {
    const wrapper = await checked({ ...available, canInstall: false })
    expect(wrapper.find('.update-install').exists()).toBe(false)
    expect(wrapper.find('a').attributes('href')).toBe(available.releaseUrl)
  })
})

describe('UpdatePanel changelog', () => {
  it('fetches the notes of the releases up to the latest, most recent first', async () => {
    const getUpdateChangelog = vi.fn(async () => [
      { version: '0.3.0', releaseUrl: 'https://example.test/0.3.0', notes: 'Three' },
      { version: '0.2.5', releaseUrl: 'https://example.test/0.2.5', notes: '' }
    ])
    const wrapper = await checked(available, { getUpdateChangelog })
    expect(wrapper.find('.update-changelog').exists()).toBe(false)
    await wrapper.find('.update-changelog-button').trigger('click')
    await flushPromises()
    const releases = wrapper.findAll('.update-release')
    expect(releases.map((r) => r.find('h4').text())).toEqual(['Version 0.3.0', 'Version 0.2.5'])
    expect(releases[0]!.find('.update-notes').text()).toBe('Three')
    expect(releases[1]!.find('.update-notes').text()).toBe('No notes.')
  })

  it('shows why the changelog could not be fetched', async () => {
    const wrapper = await checked(available, {
      getUpdateChangelog: async () => {
        throw 'GitHub answered 500.'
      }
    })
    await wrapper.find('.update-changelog-button').trigger('click')
    await flushPromises()
    expect(wrapper.find('[role="alert"]').text()).toBe('GitHub answered 500.')
  })

  it('has no changelog button without a newer release', async () => {
    const wrapper = await checked({ status: 'up-to-date', latestVersion: '0.2.0' })
    expect(wrapper.find('.update-changelog-button').exists()).toBe(false)
  })
})

describe('UpdatePanel with a release already found', () => {
  it('shows it without checking', async () => {
    const checkForUpdate = vi.fn()
    ;(window as unknown as { api: unknown }).api = {
      checkForUpdate,
      getAvailableUpdate: async () => available,
      onUpdateProgress: () => () => {}
    }
    const wrapper = mount(UpdatePanel)
    await flushPromises()
    expect(wrapper.text()).toContain('Version 0.3.0 is available.')
    expect(checkForUpdate).not.toHaveBeenCalled()
  })
})
