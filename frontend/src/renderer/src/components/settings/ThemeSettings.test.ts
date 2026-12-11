import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { includedThemes } from '../../../../shared/themes/included-themes'
import type { ThemeDefinition } from '../../../../shared/themes/theme-definition'
import ThemeAppPreview from './preview/ThemeAppPreview.vue'
import ThemeSettings from './ThemeSettings.vue'

let saved: ThemeDefinition[]
const api = {
  getSettings: vi.fn(),
  setColorTheme: vi.fn(),
  listCustomThemes: vi.fn(),
  createCustomTheme: vi.fn(),
  deleteCustomTheme: vi.fn()
}

beforeEach(() => {
  vi.clearAllMocks()
  saved = []
  api.getSettings.mockResolvedValue({ colorTheme: 'light' })
  api.setColorTheme.mockResolvedValue({ success: true })
  api.listCustomThemes.mockImplementation(async () => [...saved])
  api.createCustomTheme.mockImplementation(async (theme: ThemeDefinition) => {
    saved.push(theme)
    return { success: true }
  })
  api.deleteCustomTheme.mockImplementation(async () => {
    saved = []
    return { success: true }
  })
  ;(window as unknown as { api: unknown }).api = api
})

/** Mounts the tab (in the page when `attachTo` is given) and opens the form. */
async function openForm(attachTo?: HTMLElement): Promise<VueWrapper> {
  const wrapper = mount(ThemeSettings, { attachTo })
  await flushPromises()
  await wrapper.find('.theme-create').trigger('click')
  return wrapper
}

/** The variables the form's preview is painted with. */
const preview = (wrapper: VueWrapper): Record<string, string> =>
  wrapper.find('form').findComponent(ThemeAppPreview).props('variables')

const picker = 'input[aria-label="--color-text"]'

describe('ThemeSettings custom themes', () => {
  it('fills the form with the current theme and previews each picked color', async () => {
    const wrapper = await openForm()
    expect(preview(wrapper)).toEqual(includedThemes.light.values)
    expect(wrapper.find('#theme-scheme-hint').text()).toContain('light or a dark theme')
    expect((wrapper.find(picker).element as HTMLInputElement).value).toBe('#1a1c27')
    await wrapper.find(picker).setValue('#ff0000')
    expect(preview(wrapper)['--color-text']).toBe('#ff0000')
  })

  it('previews each theme’s pages, selecting it by a click on the preview only', async () => {
    const wrapper = mount(ThemeSettings)
    await flushPromises()
    const entry = wrapper.findAll('.theme-entry')[1]!
    expect(entry.findComponent(ThemeAppPreview).props('variables')).toEqual(
      includedThemes['catppuccin-latte'].values
    )
    await entry.findAll('[role="tab"]')[2]!.trigger('click')
    expect(entry.find('[aria-selected="true"]').text()).toBe('Settings')
    expect(api.setColorTheme).not.toHaveBeenCalled()
    await entry.find('.mock-frame').trigger('click')
    expect(api.setColorTheme).toHaveBeenCalledWith('catppuccin-latte')
  })

  it('creates the theme and selects it, then deletes it', async () => {
    const wrapper = await openForm()
    await wrapper.find('form input[type="text"]').setValue('Mine')
    await wrapper.find(picker).setValue('#ff0000')
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(saved[0]!.values['--color-text']).toBe('#ff0000')
    expect(api.setColorTheme).toHaveBeenLastCalledWith('custom:Mine')
    expect(document.getElementById('grepo-theme')!.textContent).toContain('--color-text: #ff0000')
    expect(wrapper.find('form').exists()).toBe(false)

    await wrapper.find('button[aria-label="Delete Mine"]').trigger('click')
    await wrapper.find('.theme-delete button').trigger('click')
    await flushPromises()
    expect(api.deleteCustomTheme).toHaveBeenCalledWith('Mine')
    expect(api.setColorTheme).toHaveBeenLastCalledWith('catppuccin-mocha')
    expect(wrapper.text()).not.toContain('Mine')
  })

  it('refuses a used name', async () => {
    const wrapper = await openForm()
    await wrapper.find('form input[type="text"]').setValue('Light')
    await wrapper.find('form').trigger('submit')
    expect(wrapper.find('[role="alert"]').text()).toContain('already exists')
    expect(api.createCustomTheme).not.toHaveBeenCalled()
  })

  it('edits the CSS in the advanced mode, with its documentation and checks', async () => {
    // Radios only fire `change` when they are in the page.
    const wrapper = await openForm(document.body)
    expect(wrapper.find('details').exists()).toBe(false)
    const [basic, advanced] = wrapper.findAll('input[name="theme-mode"]')
    const checked = (): boolean[] =>
      [basic!, advanced!].map((radio) => (radio.element as HTMLInputElement).checked)
    // A real click: cancelling it would make the browser put the previous radio back.
    const click = new MouseEvent('click', { bubbles: true, cancelable: true })
    advanced!.element.dispatchEvent(click)
    await flushPromises()
    expect(click.defaultPrevented).toBe(false)
    expect(checked()).toEqual([false, true])
    const textarea = wrapper.find('textarea')
    expect(textarea.element.value).toContain('--color-text: #1a1c27;')
    expect(wrapper.find('details summary').text()).toBe('Available variables')

    await textarea.setValue('--color-text: #00ff00;')
    expect(preview(wrapper)['--color-text']).toBe('#00ff00')

    await textarea.setValue('--color-text: nope;')
    expect(wrapper.find('[role="alert"]').text()).toContain('not a hex')
    expect(preview(wrapper)['--color-text']).toBe('#00ff00')
    expect(wrapper.find('button[type="submit"]').attributes('disabled')).toBeDefined()
    expect(basic!.attributes('disabled')).toBeDefined()
    await basic!.trigger('click')
    expect(wrapper.find('textarea').exists()).toBe(true)
    expect(checked()).toEqual([false, true])

    await textarea.setValue('--color-text: #0000ff;')
    await basic!.trigger('click')
    expect(checked()).toEqual([true, false])
    expect((wrapper.find(picker).element as HTMLInputElement).value).toBe('#0000ff')
    wrapper.unmount()
  })
})
