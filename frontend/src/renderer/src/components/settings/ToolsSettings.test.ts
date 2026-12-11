import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import ToolsSettings from './ToolsSettings.vue'

const api = {
  getTools: vi.fn(),
  saveTools: vi.fn(),
  pickImage: vi.fn(),
  loadToolIcon: vi.fn()
}

/** The tools last sent to the app. */
const saved = (): Record<string, unknown> =>
  api.saveTools.mock.calls[api.saveTools.mock.calls.length - 1]![0] as Record<string, unknown>

beforeEach(() => {
  vi.useFakeTimers()
  vi.clearAllMocks()
  api.getTools.mockResolvedValue({
    vscode: { enabled: true, workspaceMode: 'multiple' },
    custom: [{ id: 'a', name: 'Zed', icon: '', command: 'zed {path}' }]
  })
  api.saveTools.mockResolvedValue({ success: true })
  api.loadToolIcon.mockResolvedValue(null)
  ;(window as unknown as { api: unknown }).api = api
})
afterEach(() => vi.useRealTimers())

/** Mounts the page and waits for the tools to be read. */
async function mountSettings(): Promise<ReturnType<typeof mount>> {
  const wrapper = mount(ToolsSettings)
  await flushPromises()
  return wrapper
}

/** Lets the pause before the automatic save end. */
async function saveNow(): Promise<void> {
  await vi.advanceTimersByTimeAsync(2000)
  await flushPromises()
}

describe('ToolsSettings', () => {
  it('has the Supported tools and Custom sections, VS Code enabled for several repositories', async () => {
    const wrapper = await mountSettings()
    expect(wrapper.findAll('section').map((s) => s.attributes('aria-label'))).toEqual([
      'Supported tools',
      'Custom tools'
    ])
    expect((wrapper.find('input[type="checkbox"]').element as HTMLInputElement).checked).toBe(true)
    const select = wrapper.find('select')
    expect((select.element as HTMLSelectElement).value).toBe('multiple')
    expect(select.findAll('option').map((o) => o.text())).toEqual([
      'Never',
      'Only Multiple',
      'Always'
    ])
  })

  it('saves VS Code being disabled and the mode changed by itself', async () => {
    const wrapper = await mountSettings()
    await wrapper.find('select').setValue('always')
    await wrapper.find('input[type="checkbox"]').setValue(false)
    // A disabled tool has no mode to choose.
    expect(wrapper.find('select').attributes('disabled')).toBeDefined()
    await saveNow()
    expect(saved().vscode).toEqual({ enabled: false, workspaceMode: 'always' })
  })

  it('adds a custom tool, with its icon, and saves it', async () => {
    const wrapper = await mountSettings()
    await wrapper.find('input[aria-label="Tool name"]').setValue('Sublime')
    await wrapper.find('input[aria-label="Tool icon"]').setValue('/icons/sublime.png')
    await wrapper.find('input[aria-label="Tool command"]').setValue('subl {path}')
    await wrapper.find('form').trigger('submit')
    await saveNow()
    const custom = saved().custom as Array<Record<string, string>>
    expect(custom).toHaveLength(2)
    expect(custom[1]).toMatchObject({
      name: 'Sublime',
      icon: '/icons/sublime.png',
      command: 'subl {path}'
    })
    expect(custom[1]!.id).not.toBe('')
    expect(wrapper.findAll('.tool-item')).toHaveLength(2)
    expect((wrapper.find('input[aria-label="Tool name"]').element as HTMLInputElement).value).toBe(
      ''
    )
  })

  it('refuses an invalid tool and says why', async () => {
    const wrapper = await mountSettings()
    await wrapper.find('form').trigger('submit')
    expect(wrapper.find('form [role="alert"]').text()).toBe('Give the tool a name.')
    await wrapper.find('input[aria-label="Tool name"]').setValue('zed')
    await wrapper.find('input[aria-label="Tool command"]').setValue('x')
    await wrapper.find('form').trigger('submit')
    expect(wrapper.find('form [role="alert"]').text()).toBe('A tool is already named “zed”.')
    await saveNow()
    expect(api.saveTools).not.toHaveBeenCalled()
  })

  it('edits a tool through the form, and deletes one', async () => {
    const wrapper = await mountSettings()
    await wrapper.find('button[aria-label="Edit Zed"]').trigger('click')
    expect((wrapper.find('input[aria-label="Tool name"]').element as HTMLInputElement).value).toBe(
      'Zed'
    )
    await wrapper.find('input[aria-label="Tool command"]').setValue('zed -n {path}')
    expect(wrapper.find('form button[type="submit"]').text()).toBe('Update the tool')
    await wrapper.find('form').trigger('submit')
    await saveNow()
    expect(saved().custom).toEqual([{ id: 'a', name: 'Zed', icon: '', command: 'zed -n {path}' }])

    await wrapper.find('button[aria-label="Delete Zed"]').trigger('click')
    await saveNow()
    expect(saved().custom).toEqual([])
    expect(wrapper.text()).toContain('No custom tool yet.')
  })

  it('fills the icon with the file chosen', async () => {
    api.pickImage.mockResolvedValue('/icons/a.svg')
    const wrapper = await mountSettings()
    await wrapper.find('.tool-icon-input button').trigger('click')
    await flushPromises()
    expect((wrapper.find('input[aria-label="Tool icon"]').element as HTMLInputElement).value).toBe(
      '/icons/a.svg'
    )
  })
})
