/** Tests for styling tags from Settings → Rules (`TagStyleDialog.vue`). */
import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import RulesSettings from './RulesSettings.vue'

const api = {
  getRepoRules: vi.fn(),
  saveRepoRules: vi.fn(),
  loadImage: vi.fn()
}

beforeEach(() => {
  vi.useFakeTimers()
  api.getRepoRules.mockResolvedValue({
    namingRules: [],
    branchRules: [],
    tagRules: [{ search: 'web', tags: ['web'], target: 'name' }],
    tagStyles: {}
  })
  api.saveRepoRules.mockResolvedValue({ success: true })
  ;(window as unknown as { api: unknown }).api = api
})

afterEach(() => vi.useRealTimers())

describe('the tag style dialog', () => {
  it('styles the tag, saves it, and resets it to the default', async () => {
    const wrapper = mount(RulesSettings)
    await flushPromises()
    expect(wrapper.find('dialog').exists()).toBe(false)
    await wrapper.find('button[aria-label="Style of the tag web"]').trigger('click')

    const dialog = wrapper.find('dialog')
    expect((dialog.element as HTMLDialogElement).open).toBe(true)
    const chip = (): string => dialog.find('.tag-style-chip').attributes('style')!
    const reset = dialog.find('.tag-style-reset')
    expect(reset.attributes('disabled')).toBeDefined()

    await dialog.find('input[aria-label="Background color"]').setValue('#111111')
    await dialog.find('input[aria-label="Text color"]').setValue('#222222')
    await dialog.find('input[aria-label="Border color"]').setValue('#333333')
    await dialog.find('input[aria-label="Border size"]').setValue('2')
    expect(chip()).toContain('2px solid #333333')
    // The chip of the rule's line follows.
    expect(wrapper.find('.tag-color-chip').attributes('style')).toContain('2px solid #333333')
    await vi.runAllTimersAsync()
    expect(api.saveRepoRules).toHaveBeenLastCalledWith(
      expect.objectContaining({
        tagStyles: {
          web: { background: '#111111', text: '#222222', borderColor: '#333333', borderWidth: 2 }
        }
      })
    )

    await reset.trigger('click')
    expect(chip()).not.toContain('#111111')
    await vi.runAllTimersAsync()
    expect(api.saveRepoRules).toHaveBeenLastCalledWith(expect.objectContaining({ tagStyles: {} }))

    await dialog.find('.settings-button--primary').trigger('click')
    expect(wrapper.find('dialog').exists()).toBe(false)
  })
})
