/** Tests for the look of tags (`./tag-styles.ts`). */
import { describe, expect, it } from 'vitest'

import { automaticTagColor, isHexColor, parseTagStyles, tagCss } from './tag-styles'

describe('tag styles', () => {
  it('works a stable color out of the name, whatever its case', () => {
    expect(automaticTagColor('frontend')).toMatch(/^#[0-9A-F]{6}$/)
    expect(automaticTagColor('frontend')).toBe(automaticTagColor('FrontEnd'))
    expect(automaticTagColor('frontend')).not.toBe(automaticTagColor('backend'))
  })

  it('defaults to the automatic background, a readable text and no border', () => {
    expect(tagCss('web', {})).toMatchObject({
      background: automaticTagColor('web'),
      border: 'none'
    })
    expect(tagCss('x', { x: { background: '#FFFFFF' } }).color).toBe('#000000')
    expect(tagCss('x', { x: { background: '#101010' } }).color).toBe('#FFFFFF')
    expect(tagCss('constructor', {}).background).toBe(automaticTagColor('constructor'))
  })

  it('uses what Settings defines', () => {
    const style = { background: '#111111', text: '#222222', borderColor: '#333333', borderWidth: 2 }
    expect(tagCss('web', { web: style })).toEqual({
      background: '#111111',
      color: '#222222',
      border: '2px solid #333333'
    })
    expect(tagCss('web', { web: { text: '#222222', borderWidth: 1 } }).border).toBe(
      '1px solid #222222'
    )
  })

  it('keeps only valid parts, and drops tags left default', () => {
    expect(
      parseTagStyles({
        a: { background: '#abcdef', text: 'red', borderColor: 3, borderWidth: 99 },
        b: { borderWidth: 0 },
        c: { borderWidth: 1.5 },
        d: null
      })
    ).toEqual({ a: { background: '#ABCDEF', borderWidth: 5 } })
  })

  it('reads the colors saved before tags had styles', () => {
    expect(parseTagStyles(undefined, { x: '#abcdef', y: 'red' })).toEqual({
      x: { background: '#ABCDEF' }
    })
    expect(parseTagStyles({}, { x: '#abcdef' })).toEqual({})
    expect(parseTagStyles(undefined, undefined)).toEqual({})
  })

  it('recognizes #RRGGBB colors', () => {
    expect(isHexColor('#a1B2c3')).toBe(true)
    expect(isHexColor('#abc')).toBe(false)
    expect(isHexColor(3)).toBe(false)
  })
})
