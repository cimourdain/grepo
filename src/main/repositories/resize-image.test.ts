/** Tests for shrinking downloaded images (`./resize-image.ts`). */
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { resizeImage } from './resize-image'

const resize = vi.fn(() => ({
  toPNG: () => Buffer.from('png'),
  toJPEG: () => Buffer.from('jpeg')
}))
let height = 0

vi.mock('electron', () => ({
  nativeImage: {
    createFromBuffer: () => ({
      isEmpty: () => height === 0,
      getSize: () => ({ width: height * 2, height }),
      resize
    })
  }
}))

const original = Buffer.from('original')

beforeEach(() => {
  resize.mockClear()
  height = 400
})

describe('resizeImage', () => {
  it('shrinks a large PNG or JPEG, in its format', () => {
    expect(resizeImage(original, 'image/png').toString()).toBe('png')
    expect(resize).toHaveBeenCalledWith({ height: 88, quality: 'best' })
    expect(resizeImage(original, 'image/jpeg').toString()).toBe('jpeg')
  })

  it('keeps small, unreadable and other images as they are', () => {
    for (const type of ['image/gif', 'image/webp', 'image/svg+xml']) {
      expect(resizeImage(original, type)).toBe(original)
    }
    for (height of [88, 0]) expect(resizeImage(original, 'image/png')).toBe(original)
    expect(resize).not.toHaveBeenCalled()
  })
})
