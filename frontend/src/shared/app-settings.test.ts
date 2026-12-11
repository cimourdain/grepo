import { describe, expect, it } from 'vitest'

import {
  expandPath,
  isAbsolutePath,
  parseColorTheme,
  stripBasePath,
  validateUpdateCheckHours
} from './app-settings'

describe('expandPath', () => {
  it.each([
    ['${HOME}/code', '/home/me/code'],
    ['${HOME}', '/home/me'],
    ['$HOME/code', '/home/me/code'],
    ['~/code', '/home/me/code'],
    ['~', '/home/me'],
    ['~\\code', '/home/me\\code'],
    ['  /srv/repos ', '/srv/repos'],
    ['/a/~b', '/a/~b']
  ])('expands %s', (input, expected) => {
    expect(expandPath(input, '/home/me')).toBe(expected)
  })
})

describe('stripBasePath', () => {
  it('strips the local repositories path a path is under', () => {
    expect(stripBasePath('/home/me/code/team/api', ['/home/me/code'])).toBe('team/api')
    expect(stripBasePath('/home/me/code/api', ['/home/me/code/'])).toBe('api')
    expect(stripBasePath('C:\\code\\team\\api', ['C:\\code'])).toBe('team\\api')
  })

  it('strips the longest base, and keeps a path under none or a base itself', () => {
    const bases = ['/home/me', '/home/me/code']
    expect(stripBasePath('/home/me/code/api', bases)).toBe('api')
    expect(stripBasePath('/home/me/other/api', bases)).toBe('other/api')
    expect(stripBasePath('/srv/api', bases)).toBe('/srv/api')
    expect(stripBasePath('/home/me/code', ['/home/me/code'])).toBe('/home/me/code')
    // A sibling that merely starts with the base's text isn't under it.
    expect(stripBasePath('/home/me/codex/api', ['/home/me/code'])).toBe('/home/me/codex/api')
  })
})

describe('parseColorTheme', () => {
  it('accepts included themes only', () => {
    expect(parseColorTheme('nord-frost')).toBe('nord-frost')
    expect(parseColorTheme('sepia')).toBeNull()
    expect(parseColorTheme(3)).toBeNull()
  })
})

describe('isAbsolutePath', () => {
  it.each([
    '/home/me',
    '/',
    'C:\\Sites\\repo',
    'c:/Sites/repo',
    'D:\\',
    '\\\\server\\share\\repos'
  ])('accepts %s', (path) => {
    expect(isAbsolutePath(path)).toBe(true)
  })

  it.each(['', 'relative/dir', './here', '..\\up', 'repos', 'C:', 'C:relative', '~/code'])(
    'refuses %s',
    (path) => {
      expect(isAbsolutePath(path)).toBe(false)
    }
  )
})

describe('validateUpdateCheckHours', () => {
  it.each([null, 1, 12, 168])('accepts %s', (hours) => {
    expect(validateUpdateCheckHours(hours)).toBe('')
  })

  it.each([0, 169, 1.5, '12', undefined])('refuses %s', (hours) => {
    expect(validateUpdateCheckHours(hours)).not.toBe('')
  })
})
