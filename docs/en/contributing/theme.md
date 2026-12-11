# Theme

Components read every color from a CSS variable (`var(--color-surface)`), never a literal color. A theme is a full set of values for these variables, written on `:root` by one `<style id="grepo-theme">` element (`frontend/src/renderer/src/themes/apply-theme.ts`).

- `frontend/src/shared/themes/theme-tokens.ts` is the single list of variables; name a variable after its purpose, never its color. It holds exactly the variables the styles read (the previews aside): `theme-tokens.test.ts` fails on an unused or missing one.
- `frontend/src/shared/themes/included-themes.ts` holds the included themes: Light, then the Catppuccin, Gruvbox, Nord and Tokyo Night families, built from their palettes by `palette-theme.ts`.
- The selection is the `colorTheme` setting (`settings.json`): an included theme's key, or `custom:<name>`. `main.ts` restores the last CSS from `localStorage` before mounting so the first frame is themed, then reads the saved setting.
- The native window paints `APP_BACKGROUND_COLOR` (`frontend/src/shared/app-theme.ts`) before the renderer loads.

Two variables, `--color-pull-request-surface` (light yellow) and `--color-on-pull-request-surface` (black), have the same value in every theme (a `fixed` role in `palette-theme.ts`): the pull request count tag of a card is always light yellow with black text.

## Custom themes

Settings → Theme creates full themes (name, color scheme, every variable), saved in `custom-themes.json` and, on request, in a settings export. `frontend/src/shared/themes/custom-theme.ts` checks them: their values go into the page's CSS, so only hex and `rgb()`/`rgba()` colors are accepted. A variable added to the app later takes, in a theme saved before, the value of Light or Catppuccin Mocha, after its color scheme. The form's variable list and documentation come from `theme-tokens.ts`.

The page previews of the gallery and the form (`frontend/src/renderer/src/components/settings/preview/`) are mocks, not the real pages: when a style starts reading a variable in a new way, mirror it there, and give a new page its own preview, listed in `preview-pages.ts`. A test fails if a variable is on none of them.

To add an included theme: add its key to `colorThemes` (`frontend/src/shared/app-settings.ts`), and its definition and description in `included-themes.ts`.
