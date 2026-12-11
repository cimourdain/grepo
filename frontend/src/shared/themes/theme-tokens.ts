/**
 * The theme's variables: every CSS custom property the renderer's styles read
 * for a color, grouped and described. It is the single list of what a theme can
 * set: the included themes define all of them (`./included-themes.ts`), a custom
 * theme is checked against it (`./custom-theme.ts`), and the form creating one
 * lists it (`ThemeVariablesHelp.vue`).
 *
 * @example
 * themeTokens.includes('--color-text') // true
 * isThemeToken('--color-sepia') // false
 */

/** A theme's variables under one heading. */
export interface ThemeTokenGroup {
  /** The heading, also the comment above them in a theme's generated source. */
  label: string
  /** Each variable with what it colors. */
  tokens: Readonly<Record<string, string>>
}

/** Every variable of a theme, by group. */
export const themeTokenGroups: readonly ThemeTokenGroup[] = [
  {
    label: 'Surfaces',
    tokens: {
      '--color-background': 'The window, and fields and rows set inside a surface.',
      '--color-surface': 'Cards, panels and the sidebar.',
      '--color-surface-hover': 'A card under the pointer.',
      '--color-surface-raised': 'Buttons and controls on a surface.',
      '--color-surface-active': 'A selected entry or pressed control.',
      '--color-neutral-surface': 'Tags and badges that carry no status.'
    }
  },
  {
    label: 'Borders',
    tokens: {
      '--color-border': 'Default borders and separators.',
      '--color-border-strong': 'Borders under the pointer, and checkbox and preview outlines.'
    }
  },
  {
    label: 'Text',
    tokens: {
      '--color-text': 'Main text.',
      '--color-text-secondary': 'Text of controls and less prominent content.',
      '--color-text-muted': 'Hints, labels and secondary details.',
      '--color-on-accent': 'Text of primary buttons.',
      '--color-on-solid':
        'The check mark of a filter checkbox, and the close button under the pointer.'
    }
  },
  {
    label: 'Accent',
    tokens: {
      '--color-accent': 'Links, focus, selected states and informative text.',
      '--color-accent-surface': 'Background of informative tags and badges.'
    }
  },
  {
    label: 'Success',
    tokens: {
      '--color-success': 'Positive text: saved, cloned.',
      '--color-success-soft': 'Text of a successful pull request status.',
      '--color-success-surface': 'Background of positive badges.',
      '--color-success-strong': 'An “only” filter checkbox.'
    }
  },
  {
    label: 'Warning',
    tokens: {
      '--color-warning': 'Cautionary text: missing items and problems.',
      '--color-warning-surface': 'Background of cautionary badges.'
    }
  },
  {
    label: 'Danger',
    tokens: {
      '--color-danger': 'Errors and invalid fields.',
      '--color-danger-soft': 'Text of a failed pull request status.',
      '--color-danger-surface': 'Background of a failed pull request status.',
      '--color-danger-strong':
        'An “exclude” filter checkbox, and the close button under the pointer.'
    }
  },
  {
    label: 'Shadow',
    tokens: {
      '--color-shadow': 'Shadow of floating panels.'
    }
  },
  {
    label: 'Pull requests',
    tokens: {
      '--color-pull-request-surface': 'Background of the pull request count tag of a card.',
      '--color-on-pull-request-surface': 'Text of the pull request count tag of a card.'
    }
  },
  {
    label: 'Navigation',
    tokens: {
      '--color-nav-active': 'Background of the current page’s sidebar entry.',
      '--color-on-nav-active': 'Text and icon of the current page’s sidebar entry.'
    }
  },
  {
    label: 'Scrollbars',
    tokens: {
      '--color-scrollbar-thumb': 'The part of a scrollbar that moves.',
      '--color-scrollbar-track': 'The groove a scrollbar moves in.'
    }
  }
]

/** Every variable of a theme. */
export const themeTokens: readonly string[] = themeTokenGroups.flatMap((group) =>
  Object.keys(group.tokens)
)

/**
 * Tells whether a name is one of the theme's variables.
 *
 * @param name - a CSS property name.
 */
export function isThemeToken(name: string): boolean {
  return themeTokens.includes(name)
}
