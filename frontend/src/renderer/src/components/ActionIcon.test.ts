import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { forgetToolIcons } from '../tools/tool-icons'
import ActionIcon from './ActionIcon.vue'

const api = { loadToolIcon: vi.fn() }

beforeEach(() => {
  vi.clearAllMocks()
  forgetToolIcons()
  ;(window as unknown as { api: unknown }).api = api
})

describe('ActionIcon', () => {
  it('draws the icons of Github, Circleci and VS Code, and a terminal for a tool without image', () => {
    for (const action of ['github', 'circleci', 'vscode', 'tool:a']) {
      const wrapper = mount(ActionIcon, { props: { action } })
      expect(wrapper.find('svg').exists()).toBe(true)
      expect(wrapper.find('img').exists()).toBe(false)
    }
    expect(api.loadToolIcon).not.toHaveBeenCalled()
  })

  it('shows the image of a custom tool, and asks the app once for many buttons', async () => {
    api.loadToolIcon.mockResolvedValue('data:image/png;base64,AAAA')
    const props = { action: 'tool:a', icon: 'https://example.com/a.png' }
    const wrappers = [mount(ActionIcon, { props }), mount(ActionIcon, { props })]
    await flushPromises()
    for (const wrapper of wrappers) {
      expect(wrapper.find('img').attributes('src')).toBe('data:image/png;base64,AAAA')
    }
    expect(api.loadToolIcon).toHaveBeenCalledTimes(1)
    expect(api.loadToolIcon).toHaveBeenCalledWith('https://example.com/a.png')
  })

  it('falls back to the terminal when the image can’t be read, and asks again later', async () => {
    api.loadToolIcon.mockResolvedValue(null)
    const props = { action: 'tool:a', icon: '/missing.png' }
    const wrapper = mount(ActionIcon, { props })
    await flushPromises()
    expect(wrapper.find('img').exists()).toBe(false)
    expect(wrapper.find('svg').exists()).toBe(true)
    mount(ActionIcon, { props })
    await flushPromises()
    expect(api.loadToolIcon).toHaveBeenCalledTimes(2)
  })
})
