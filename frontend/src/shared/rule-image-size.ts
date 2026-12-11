/**
 * The largest a rule's image is ever shown, which downloaded images are resized to.
 *
 * @example
 * RULE_IMAGE_MAX_HEIGHT // 88
 */
import { FONT_SIZE_RANGE } from './repo-views'

/** A card's title font size, in `em` of the view's (`RepositoryCard.vue`). */
export const CARD_TITLE_EM = 1.05

/** The height of an image in a card's title, in `em` of it: the largest place one shows. */
export const CARD_TITLE_IMAGE_EM = 1.3

/** Device pixels per CSS pixel kept sharp: high density screens. */
const PIXEL_DENSITY = 2

/** In pixels, with the largest view font size. */
export const RULE_IMAGE_MAX_HEIGHT = Math.ceil(
  FONT_SIZE_RANGE.max * CARD_TITLE_EM * CARD_TITLE_IMAGE_EM * PIXEL_DENSITY
)
