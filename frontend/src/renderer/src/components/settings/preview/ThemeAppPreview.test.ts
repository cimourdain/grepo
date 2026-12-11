/**
 * Tests for the theme preview (`ThemeAppPreview.vue`): it shows every variable, and the page
 * showing what changed.
 */
import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'

import { includedThemes } from '../../../../../shared/themes/included-themes'
import { themeTokens } from '../../../../../shared/themes/theme-tokens'
import { previewPages } from './preview-pages'
import ThemeAppPreview from './ThemeAppPreview.vue'
import frame from './ThemeAppPreview.vue?raw'

const { values } = includedThemes.light

describe('ThemeAppPreview', () => {
  it('has, for every variable, a page showing it', () => {
    const sources = [frame, ...previewPages.map((page) => page.source)].join('')
    expect(themeTokens.filter((token) => !sources.includes(`var(${token})`))).toEqual([])
  })

  it('paints the mock window only, and follows what changes', async () => {
    const wrapper = mount(ThemeAppPreview, {
      props: { variables: { ...values }, colorScheme: 'light' }
    })
    const selected = (): string => wrapper.find('[aria-selected="true"]').text()
    const change = (token: string): Promise<void> =>
      wrapper.setProps({ variables: { ...wrapper.props('variables'), [token]: '#ff0000' } })

    expect(wrapper.find('.mock-window').attributes('style')).toContain('--color-text: #1a1c27')
    expect(selected()).toBe('Repos')
    await change('--color-danger-soft')
    expect(selected()).toBe('Pull requests')
    // The title bar is around every page: nothing to switch to.
    await change('--color-on-solid')
    expect(selected()).toBe('Pull requests')
    await change('--color-pull-request-surface')
    expect(selected()).toBe('Repos')
    await wrapper.findAll('[role="tab"]')[2]!.trigger('click')
    expect(selected()).toBe('Settings')
  })
})
