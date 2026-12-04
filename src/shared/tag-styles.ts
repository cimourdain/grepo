/**
 * The look of tags. Each part of a tag's style (background, text color, border color and size) is
 * the one chosen in Settings → Rules, else the default one: a background worked out from the tag's
 * name (the same name always gives the same color), a text readable on the background, no border.
 *
 * @example
 * tagCss('frontend', {}) // { background: '#…', color: '#FFFFFF', border: 'none' }
 * tagCss('web', { web: { background: '#336699', borderWidth: 2 } }).border // '2px solid #FFFFFF'
 */
import { foregroundOn, hslToHex } from './color'

/** What Settings defines for a tag; a part left out keeps its default. */
export interface TagStyle {
  /** `#RRGGBB`. */
  background?: string
  /** `#RRGGBB`. */
  text?: string
  /** `#RRGGBB`. */
  borderColor?: string
  /** In pixels, 1 to `TAG_BORDER_MAX_WIDTH`; left out: no border. */
  borderWidth?: number
}

/** The widest border of a tag, in pixels. */
export const TAG_BORDER_MAX_WIDTH = 5

/** Matches a `#RRGGBB` color. */
const HEX_COLOR = /^#[0-9a-fA-F]{6}$/

/**
 * Tells whether a value is a `#RRGGBB` color.
 *
 * @param value - the value (untrusted).
 */
export function isHexColor(value: unknown): value is string {
  return typeof value === 'string' && HEX_COLOR.test(value)
}

/**
 * Works out a color from a tag's name: its hash gives the hue.
 *
 * @param tag - the tag.
 * @returns a `#RRGGBB` color, dark enough for light text.
 */
export function automaticTagColor(tag: string): string {
  let hash = 0
  for (const character of tag.toLowerCase()) hash = (hash * 31 + character.charCodeAt(0)) >>> 0
  return hslToHex(hash % 360, 0.5, 0.4)
}

/**
 * Keeps the valid parts of a style.
 *
 * @param value - the style (untrusted).
 */
function parseTagStyle(value: unknown): TagStyle {
  const raw = (typeof value === 'object' && value !== null ? value : {}) as Record<string, unknown>
  const style: TagStyle = {}
  for (const part of ['background', 'text', 'borderColor'] as const) {
    const color = raw[part]
    if (isHexColor(color)) style[part] = color.toUpperCase()
  }
  const width = raw.borderWidth
  if (typeof width === 'number' && Number.isInteger(width) && width > 0) {
    style.borderWidth = Math.min(width, TAG_BORDER_MAX_WIDTH)
  }
  return style
}

/**
 * Normalizes the tag styles of a file or of the page. Rules saved before tags had styles hold
 * `tagColors` (a background color by tag) instead: they are read as backgrounds.
 *
 * @param styles - the `tagStyles` (untrusted).
 * @param colors - the former `tagColors` (untrusted), read when there are no styles.
 * @returns the styles by tag, without the tags left entirely default.
 */
export function parseTagStyles(styles: unknown, colors?: unknown): Record<string, TagStyle> {
  const entriesOf = (value: unknown): Array<[string, unknown]> =>
    typeof value === 'object' && value !== null ? Object.entries(value) : []
  const source: Array<[string, unknown]> =
    typeof styles === 'object' && styles !== null
      ? entriesOf(styles)
      : entriesOf(colors).map(([tag, background]) => [tag, { background }])
  return Object.fromEntries(
    source
      .map(([tag, style]) => [tag, parseTagStyle(style)] as const)
      .filter(([, style]) => Object.keys(style).length > 0)
  )
}

/** A tag's style with every part decided. */
export type ResolvedTagStyle = Required<TagStyle>

/**
 * Gives every part of a tag's style, the defaults filled in. The default border color is the text's.
 *
 * @param tag - the tag.
 * @param styles - the styles defined in Settings, by tag.
 */
export function resolveTagStyle(
  tag: string,
  styles: Readonly<Record<string, TagStyle>>
): ResolvedTagStyle {
  // Own properties only: a tag may be named like an object's (`constructor`).
  const style = parseTagStyle(Object.hasOwn(styles, tag) ? styles[tag] : {})
  const background = style.background ?? automaticTagColor(tag)
  const text = style.text ?? foregroundOn(background)
  return {
    background,
    text,
    borderColor: style.borderColor ?? text,
    borderWidth: style.borderWidth ?? 0
  }
}

/**
 * Gives the CSS of a tag chip.
 *
 * @param tag - the tag.
 * @param styles - the styles defined in Settings, by tag.
 */
export function tagCss(
  tag: string,
  styles: Readonly<Record<string, TagStyle>>
): { background: string; color: string; border: string } {
  const { background, text, borderColor, borderWidth } = resolveTagStyle(tag, styles)
  return {
    background,
    color: text,
    border: borderWidth > 0 ? `${borderWidth}px solid ${borderColor}` : 'none'
  }
}
