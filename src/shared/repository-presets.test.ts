import { describe, expect, it } from 'vitest'

import { parsePreset, presetRoute, presetSidebarLabel } from './repository-presets'
import { defaultAttributes } from './repo-views'

const ALL = defaultAttributes()

describe('repository presets', () => {
  it('parses a preset, defaulting the sidebar settings', () => {
    expect(parsePreset({ name: ' Web ', search: '-web$' })).toEqual({
      name: 'Web',
      search: '-web$',
      searchMode: 'regex',
      tagFilter: {},
      orgFilter: {},
      viewId: '',
      attributes: ALL,
      sort: [{ key: 'name', direction: 'asc' }],
      pullRequestRange: { min: null, max: null },
      sidebarEnabled: true,
      sidebarName: ''
    })
    expect(
      parsePreset({ name: 'a', search: '', sort: [{ key: 'pullRequests', direction: 'desc' }] })
        ?.sort
    ).toEqual([{ key: 'pullRequests', direction: 'desc' }])
  })

  it('refuses what cannot be a preset', () => {
    expect(parsePreset(null)).toBeNull()
    expect(parsePreset({ name: '  ', search: '' })).toBeNull()
    expect(parsePreset({ name: 'a' })).toBeNull()
  })

  it('labels with the sidebar name when set, and encodes the route', () => {
    const preset = {
      name: 'A b',
      search: '',
      searchMode: 'regex' as const,
      tagFilter: {},
      orgFilter: {},
      viewId: '',
      attributes: ALL,
      sort: [],
      pullRequestRange: { min: null, max: null },
      sidebarEnabled: true,
      sidebarName: ''
    }
    expect(presetSidebarLabel(preset)).toBe('A b')
    expect(presetSidebarLabel({ ...preset, sidebarName: 'AB' })).toBe('AB')
    expect(presetRoute('A b')).toBe('/repos/preset/A%20b')
  })
})
