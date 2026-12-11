/** Tests for the image replacements of Settings → Rules (`RulesSettings.vue`). */
import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import RulesSettings from './RulesSettings.vue'

const api = {
  getRepoRules: vi.fn(),
  saveRepoRules: vi.fn(),
  loadImage: vi.fn(),
  reloadImage: vi.fn()
}

beforeEach(() => {
  vi.useFakeTimers()
  api.getRepoRules.mockResolvedValue({
    namingRules: [{ search: 'shop', type: 'image', value: '' }],
    branchRules: [],
    tagRules: [],
    tagStyles: {}
  })
  api.saveRepoRules.mockResolvedValue({ success: true })
  api.loadImage.mockResolvedValue('data:image/png;base64,AQID')
  ;(window as unknown as { api: unknown }).api = api
})

afterEach(() => vi.useRealTimers())

describe('Rules image replacements', () => {
  it('offers local and remote images, downloading an address once typed', async () => {
    const wrapper = mount(RulesSettings)
    await flushPromises()
    const type = wrapper.find('select[aria-label="Naming rule 1 replacement type"]')
    expect(type.findAll('option').map((option) => option.text())).toEqual([
      'Text',
      'Local Image',
      'Remote Image'
    ])
    const browse = (): boolean => wrapper.find('.naming-rule').text().includes('Browse')
    expect(browse()).toBe(true)

    await type.setValue('remote-image')
    expect(browse()).toBe(false)
    const address = wrapper.find('input[aria-label="Naming rule 1 replacement"]')
    await address.setValue('https://example.com/lo')
    await vi.advanceTimersByTimeAsync(300)
    await address.setValue('https://example.com/logo.png')
    expect(api.loadImage).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1_200)
    expect(api.loadImage.mock.calls).toEqual([['https://example.com/logo.png', true]])
    expect(wrapper.find('.rule-image-preview').attributes('src')).toContain('data:image/png')
    expect(api.saveRepoRules).toHaveBeenLastCalledWith(
      expect.objectContaining({
        namingRules: [
          { search: 'shop', type: 'remote-image', value: 'https://example.com/logo.png' }
        ]
      })
    )

    const reload = wrapper.find('.rule-image-reload')
    const preview = (): string => wrapper.find('.rule-image-preview').attributes('src')!
    api.reloadImage.mockResolvedValueOnce('data:image/png;base64,BAUG')
    await reload.trigger('click')
    await flushPromises()
    expect(api.reloadImage).toHaveBeenCalledWith('https://example.com/logo.png')
    expect(preview()).toBe('data:image/png;base64,BAUG')

    api.reloadImage.mockResolvedValueOnce(null)
    await reload.trigger('click')
    await flushPromises()
    expect(preview()).toBe('data:image/png;base64,BAUG')
    expect(wrapper.find('.naming-rule [role="alert"]').text()).toBe('The download failed.')
  })
})
