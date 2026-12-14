# Theme

## Set application themes

**Settings → Theme** changes the look of the application. Pick a theme from the gallery by clicking its name or its preview: it is applied at once and remembered for the next start. Each theme is previewed on a mock of the app, with made-up data, whose **Repos**, **Pull requests** and **Settings** buttons change the page shown.

![Settings → Theme: the gallery of themes](../../images/settings-theme.png)

## Included themes

Grepo comes with a Light theme and the Catppuccin, Gruvbox, Nord and Tokyo Night families, each with its variants. **Catppuccin Mocha** is the default. Open a theme to see the application using it.

::: details Light

Dark text on light surfaces.

![The Repos page in Light](../../images/theme-light.png)

:::

::: details Catppuccin Latte

Catppuccin’s light flavor.

![The Repos page in Catppuccin Latte](../../images/theme-catppuccin-latte.png)

:::

::: details Catppuccin Frappé

Catppuccin’s lightest dark flavor.

![The Repos page in Catppuccin Frappé](../../images/theme-catppuccin-frappe.png)

:::

::: details Catppuccin Macchiato

Catppuccin’s medium dark flavor.

![The Repos page in Catppuccin Macchiato](../../images/theme-catppuccin-macchiato.png)

:::

::: details Catppuccin Mocha

Catppuccin’s darkest flavor. The default.

![The Repos page in Catppuccin Mocha](../../images/theme-catppuccin-mocha.png)

:::

::: details Gruvbox Dark

Retro warm colors on charcoal.

![The Repos page in Gruvbox Dark](../../images/theme-gruvbox-dark.png)

:::

::: details Gruvbox Light

Retro warm colors on cream.

![The Repos page in Gruvbox Light](../../images/theme-gruvbox-light.png)

:::

::: details Gruvbox Material Dark

Gruvbox softened, on charcoal.

![The Repos page in Gruvbox Material Dark](../../images/theme-gruvbox-material-dark.png)

:::

::: details Gruvbox Material Light

Gruvbox softened, on cream.

![The Repos page in Gruvbox Material Light](../../images/theme-gruvbox-material-light.png)

:::

::: details Nord Polar Night

Arctic blues on dark slate.

![The Repos page in Nord Polar Night](../../images/theme-nord-polar-night.png)

:::

::: details Nord Snow Storm

Arctic blues on snowy white.

![The Repos page in Nord Snow Storm](../../images/theme-nord-snow-storm.png)

:::

::: details Nord Frost

Polar Night in colder blues.

![The Repos page in Nord Frost](../../images/theme-nord-frost.png)

:::

::: details Nord Aurora

Polar Night led by the northern lights’ purple.

![The Repos page in Nord Aurora](../../images/theme-nord-aurora.png)

:::

::: details Tokyo Night

Neon accents on deep navy.

![The Repos page in Tokyo Night](../../images/theme-tokyo-night.png)

:::

::: details Tokyo Night Storm

Neon accents on a lighter navy.

![The Repos page in Tokyo Night Storm](../../images/theme-tokyo-night-storm.png)

:::

::: details Tokyo Night Light

Muted accents on cool grey.

![The Repos page in Tokyo Night Light](../../images/theme-tokyo-night-light.png)

:::

## Custom themes

**Create a theme** makes your own, starting from the values of the selected theme. Give it a name and set its colors in one of the two modes below. Beside the fields, the same preview as in the gallery follows every change: title bar, sidebar, scrollbar and page, hover and selected states included. When you change a color that the page shown doesn’t use, the preview moves to a page that does.

**Create theme** saves it and applies it. Your themes appear after the included ones, each with a **Delete** button (deleting the selected one brings back the default theme). A theme can't be edited: create a new one from it, then delete the old one. They can be [exported and imported](./import-export.md).

### Basic mode

Choose the **color scheme** (light or dark), then set each variable with its **color picker**. The color scheme changes none of these colors: it sets how the controls drawn by the system look (checkboxes, radio buttons, drop-down lists), so choose the one matching your background. The preview's Settings page shows it.

![Creating a theme in basic mode: a color picker per variable, beside the preview](../../images/settings-theme-form.png)

### Advanced mode

Write the **CSS variables** in the text area, which starts with the current values. A mistake is said under the text area; you can create the theme, or go back to basic mode, once it is fixed.

![Creating a theme in advanced mode: the CSS variables and their documentation, beside the preview](../../images/settings-theme-form-advanced.png)

The form documents the variables under **Available variables**, repeated here. Write `name: value;` declarations, inside `:root { … }` or alone; `/* comments */` are allowed. A value is a hex color (`#rrggbb`, `#rrggbbaa`) or `rgb()` / `rgba()`. A variable you don’t set keeps the value the form started with. `color-scheme` is `light` or `dark`: the system’s controls follow it.

```css
:root {
  color-scheme: dark;
  --color-background: #1e1e2e;
  --color-text: #cdd6f4;
}
```

::: details Available variables

**Surfaces**:

| Variable                  | What it colors                                        |
| ------------------------- | ----------------------------------------------------- |
| `--color-background`      | The window, and fields and rows set inside a surface. |
| `--color-surface`         | Cards, panels and the sidebar.                        |
| `--color-surface-hover`   | A card under the pointer.                             |
| `--color-surface-raised`  | Buttons and controls on a surface.                    |
| `--color-surface-active`  | A selected entry or pressed control.                  |
| `--color-neutral-surface` | Tags and badges that carry no status.                 |

**Borders**:

| Variable                | What it colors                                                |
| ----------------------- | ------------------------------------------------------------- |
| `--color-border`        | Default borders and separators.                               |
| `--color-border-strong` | Borders under the pointer, and checkbox and preview outlines. |

**Text**:

| Variable                 | What it colors                                                               |
| ------------------------ | ---------------------------------------------------------------------------- |
| `--color-text`           | Main text.                                                                   |
| `--color-text-secondary` | Text of controls and less prominent content.                                 |
| `--color-text-muted`     | Hints, labels and secondary details.                                         |
| `--color-on-accent`      | Text of primary buttons.                                                     |
| `--color-on-solid`       | The check mark of a filter checkbox, and the close button under the pointer. |

**Accent**:

| Variable                 | What it colors                                      |
| ------------------------ | --------------------------------------------------- |
| `--color-accent`         | Links, focus, selected states and informative text. |
| `--color-accent-surface` | Background of informative tags and badges.          |

**Success**:

| Variable                  | What it colors                            |
| ------------------------- | ----------------------------------------- |
| `--color-success`         | Positive text: saved, cloned.             |
| `--color-success-soft`    | Text of a successful pull request status. |
| `--color-success-surface` | Background of positive badges.            |
| `--color-success-strong`  | An “only” filter checkbox.                |

**Warning**:

| Variable                  | What it colors                               |
| ------------------------- | -------------------------------------------- |
| `--color-warning`         | Cautionary text: missing items and problems. |
| `--color-warning-surface` | Background of cautionary badges.             |

**Danger**:

| Variable                 | What it colors                                                        |
| ------------------------ | --------------------------------------------------------------------- |
| `--color-danger`         | Errors and invalid fields.                                            |
| `--color-danger-soft`    | Text of a failed pull request status.                                 |
| `--color-danger-surface` | Background of a failed pull request status.                           |
| `--color-danger-strong`  | An “exclude” filter checkbox, and the close button under the pointer. |

**Shadow**:

| Variable         | What it colors             |
| ---------------- | -------------------------- |
| `--color-shadow` | Shadow of floating panels. |

**Pull requests**:

| Variable                          | What it colors                                      |
| --------------------------------- | --------------------------------------------------- |
| `--color-pull-request-surface`    | Background of the pull request count tag of a card. |
| `--color-on-pull-request-surface` | Text of the pull request count tag of a card.       |

**Navigation**:

| Variable                | What it colors                                     |
| ----------------------- | -------------------------------------------------- |
| `--color-nav-active`    | Background of the current page’s sidebar entry.    |
| `--color-on-nav-active` | Text and icon of the current page’s sidebar entry. |

**Scrollbars**:

| Variable                  | What it colors                      |
| ------------------------- | ----------------------------------- |
| `--color-scrollbar-thumb` | The part of a scrollbar that moves. |
| `--color-scrollbar-track` | The groove a scrollbar moves in.    |

:::
