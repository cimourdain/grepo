/** Tests for the size downloaded rule images are kept at (`./rule-image-size.ts`). */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import { CARD_TITLE_EM, CARD_TITLE_IMAGE_EM, RULE_IMAGE_MAX_HEIGHT } from './rule-image-size'

describe('the rule images’ size', () => {
  it('follows the card’s styles', () => {
    const card = readFileSync(
      join(__dirname, '../renderer/src/components/RepositoryCard.vue'),
      'utf8'
    )
    const rule = (selector: string): string =>
      new RegExp(`\\n\\.${selector} \\{([^}]*)\\}`).exec(card)![1]!
    expect(rule('repository-card-title')).toContain(`font-size: ${CARD_TITLE_EM}em`)
    expect(rule('repository-card-title-image')).toContain(`height: ${CARD_TITLE_IMAGE_EM}em`)
    expect(RULE_IMAGE_MAX_HEIGHT).toBe(88)
  })
})
