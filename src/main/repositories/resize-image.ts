/**
 * Shrinks a downloaded image to the largest size the app shows it, with Electron's `nativeImage`,
 * which reads PNG and JPEG only: other images (GIF, whose animation it would lose, WebP, and SVG,
 * which has no size in pixels) are kept as they are.
 *
 * @example
 * resizeImage(bytes, 'image/png') // the PNG, at most `RULE_IMAGE_MAX_HEIGHT` pixels high
 */
import { nativeImage } from 'electron'

import { RULE_IMAGE_MAX_HEIGHT } from '../../shared/rule-image-size'

/** The quality a resized JPEG is written with. */
const JPEG_QUALITY = 90

/**
 * Resizes an image, keeping its proportions and format. A smaller one is never enlarged.
 *
 * @param bytes - the image.
 * @param type - its MIME type.
 * @returns the resized image, or `bytes` when it needs or allows no resizing.
 */
export function resizeImage(bytes: Buffer, type: string): Buffer {
  if (type !== 'image/png' && type !== 'image/jpeg') return bytes
  const image = nativeImage.createFromBuffer(bytes)
  if (image.isEmpty() || image.getSize().height <= RULE_IMAGE_MAX_HEIGHT) return bytes
  const resized = image.resize({ height: RULE_IMAGE_MAX_HEIGHT, quality: 'best' })
  return type === 'image/png' ? resized.toPNG() : resized.toJPEG(JPEG_QUALITY)
}
