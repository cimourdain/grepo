import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { includedThemes } from '../../shared/themes/included-themes'
import { ConfigLocation } from '../config/config-location'
import { CustomThemesStore } from './custom-themes-store'

let folder: string
let store: CustomThemesStore

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'grepo-themes-'))
  store = new CustomThemesStore(new ConfigLocation(folder))
})
afterEach(() => rmSync(folder, { recursive: true, force: true }))

describe('CustomThemesStore', () => {
  it('saves, lists and deletes themes, refusing used names and invalid themes', () => {
    const theme = { ...includedThemes.light, name: 'Mine' }
    expect(store.create(theme)).toEqual({ success: true })
    expect(store.list()).toEqual([theme])
    expect(store.create({ ...theme, name: 'MINE' }).success).toBe(false)
    expect(store.create({ ...theme, name: 'Light' }).success).toBe(false)
    expect(store.create({ name: 'Bad' }).success).toBe(false)
    store.delete('Mine')
    expect(store.list()).toEqual([])
  })
})
