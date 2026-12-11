# Settings

The sections of the **Settings** page. **Settings** in the sidebar is not a page: click it to unfold or fold its submenu (folded by default), whose entries open the sections: **General**, **Git**, **Tools**, **Rules**, **View**, **Theme** and **Import/Export**. The submenu unfolds by itself when a link opens a Settings section.

## General

**Settings → General** tells Grepo where your repositories are and where it keeps its own files. It has three sections:

- **Local repositories**: the folders inspected recursively (up to three folders deep) to identify the git repositories of this computer. Add several with **Add a path**; the **Refresh** button inspects them again, to run whenever you clone or remove a repository. Narrowing the paths to the folder holding your repositories makes the inspection faster.
- **Configuration**: the local configuration path, the folder where Grepo saves its settings, rules, views and presets. Choosing another folder copies the existing files there.
- **Updates**: **Check for new releases every (hours)**, how often Grepo asks GitHub for a [new release](./about.md) in the background: 12 by default, from 1 to 168; empty means never. It also checks when it starts.

![Settings → General](../images/settings-general.png)

## Git

The **Settings → Git** section manages **git profiles**: your accounts on git services, as many as you want (a work and a personal GitHub, a GitLab, a Gitea…).

**Add a git profile**, the form before the tabs, takes a **Service** (GitHub, GitLab or Gitea), a **Profile name** (unique, up to 40 characters) and, for GitLab and Gitea, an optional **Host** for a self-hosted server (`git.example.org`; `gitlab.com` and `gitea.com` by default). GitHub is always github.com (GitHub Enterprise is a future improvement).

Below it, **one tab per profile**, named with its service's icon and the profile name. A tab logs in with a personal access token (GitHub: the `repo` scope gives access to private repositories; GitLab: `read_api`; Gitea: a token with read access), and **Delete the profile** removes it with everything saved for it. Logging out forgets the token and what was saved from the service.

Once logged in, a **GitHub** profile shows, in this order, the sections below. For **GitLab and Gitea** profiles the login works, and a profile logged in appears in the sidebar and the Pull Requests menu, but listing organizations, teams and repositories, cloning and fetching pull requests are **future improvements**. A profile that existed before profiles (the former Github tab) becomes the profile **GitHub** and keeps its token and data.

### Organizations and teams

The organizations you belong to, each with your teams in it, as nested checkboxes. Everything starts enabled; a disabled organization (and so its teams) or team is left out below. The account is inspected on its own the first time, and **Refresh organizations and teams** inspects it again. Listing teams needs the `read:org` scope on the token. For an organization that uses SAML single sign-on, the token must also be authorized for it (github.com/settings/tokens → the token → **Configure SSO**): otherwise GitHub silently leaves that organization's teams out, and Grepo shows a warning naming the organization.

### Pull request

**Settings → Git → a GitHub profile → Pull Request** sets the **background fetch** of the pull requests the Repos page shows (their count tag and their links):

- **Background fetch query**: the GitHub search the fetch runs, `AND`, `OR` and parentheses included. It starts as the default query of the Pull Requests page. Saved by itself once valid.
- **Auto Refresh frequency** (minutes, 1 to 1440): how often the fetch runs by itself. Empty (the default): never; the pull requests are then only fetched with the button below. When set, the fetch also runs when Grepo starts and when you log in.
- **Force refresh**: fetches now, with the saved query. The line next to it says when the last fetch was and how many pull requests it found, and a failure says why. The failed fetch keeps the previous result.

When a fetch finds pull requests that the previous one didn't have, Grepo shows a **system notification** ("3 new pull requests in example/api, …"). Clicking it brings the window forward and opens the Repos page showing only the repositories of the new pull requests, with the other filters cleared and a **Show all** button above the grid to go back. The first fetch ever sends no notification (everything would be new), and neither does a system without notifications.

Each fetch replaces the previous result, saved locally (`github-pull-requests.json` for the first profile, `git-<id>-pull-requests.json` for the others; logging out clears it). The fetch keeps the first 50 results. The Pull Requests page runs its own searches and saves nothing.

### Repositories

**Inspect repositories** lists the repositories of which an enabled team is a **code owner**, that is, named (`@org/team`) in its CODEOWNERS file (`.github/CODEOWNERS`, `CODEOWNERS` or `docs/CODEOWNERS`, in GitHub's order). To keep the number of requests low, only the repositories an enabled team has access to are checked (a team can only own code in a repository it has access to), and archived repositories are left out. Each repository is marked:

- **cloned**: a repository of the Local repositories path has its GitHub remote (the local folders are read again at each inspection); its local path shows;
- **missing**: not found locally, with its own **folder field** (it suggests your local repositories paths) and a **Clone** button. It runs `git clone` over SSH (`git@github.com:org/name.git`, with your own SSH keys: the token isn't used) into `<folder>/<name>`. The folder is optional: empty, the first Local repositories path is used. A repository cloned into a folder outside the local repositories paths stays "cloned" as long as that folder is a git clone. The folder must not exist yet, and the repository then shows as cloned.

The result of the last inspection is **saved locally** (`github-repositories.json`) and shown again when you open the section, brought up to date with the local repositories; click **Inspect repositories** to ask GitHub again. Logging out forgets it.

![Settings → Git: the form adding a profile, one tab per profile (provider icon and name), then the organizations and teams of a GitHub profile](../images/settings-git.png)

![The repositories inspection: cloned and missing repositories, with their folder field and Clone button](../images/settings-git-repositories.png)

## Tools

**Settings → Tools** manages the tools the buttons of the Repos and the Pull Requests pages open a repository with. Each enabled tool has a button on every repository (and on the pull requests of a local repository), and an entry in the Repos page's action menu; the **All** action runs every enabled tool. The changes are saved by themselves, and the pages follow.

### Supported tools

**VS Code** is the only supported tool for now:

- **Enabled**: on by default; when disabled, its button and its menu entry are gone.
- **Open in a VS Code workspace:** (a selector): how the repositories are opened, with the `code` command (which must be in the `PATH`):
  - **Never**: each repository opens in a window of its own, with one command per repository.
  - **Only Multiple** (default): a repository (the button of a card or of a pull request) opens in a plain window, without a workspace; several selected repositories open together in one window, through a temporary workspace file.
  - **Always**: repositories open in a workspace, even a single one.

### Custom

Define your own tools. The form has:

- **Name**: shown when you hover its button and in the action menu; every tool has its own name.
- **Icon** (optional): an `https://…` image address or a local file (**Choose…** opens a file dialog). It is shown on the tool's button, on the repositories and on the pull requests. The image is shrunk (to 32 pixels high) and kept in Grepo's data folder: an address is downloaded once and never requested again when buttons are shown, and a local file is read again when it changes. A terminal icon is shown without an icon, or when the image can't be read (the address is tried again a few minutes later).
- **Command**: run through the shell (`sh -c`, or `cmd /C` on Windows) in the repository's folder, once per repository when several are selected. It can use the placeholders `{path}` (the repository's local path), `{name}` (its name) and `{org}` (its GitHub organization, empty without a remote). Each is replaced by its value, already quoted for the shell: don't put quotes around it. For example `zed {path}`, or `my-script {org} {name}`.

The list below the form shows the tools; each can be **edited** (the form is filled with it) or **deleted**.

![Settings → Tools: VS Code's settings, the form and the custom tools with their icons](../images/settings-tools.png)

A command that can't start, or a tool deleted meanwhile, is reported under the buttons like any other failed action.

## Repos rules

**Settings → Rules** has two sections, naming rules and tags rules, saved by themselves once valid. Search queries are regular expressions, case-insensitive; an invalid one is outlined in red and refused on save.

![Settings → Rules: naming rules, tags rules and the naming test field](../images/settings-rules.png)

### Regular expressions

Every search query of the Rules section is a JavaScript regular expression, case-insensitive and matching anywhere in the text. An information block at the top of the section gives examples: `shop` (contains), `^shop` (starts with), `-web$` (ends with), `^(main|master)$` (exactly), and `^(?!(main|master)$)` (anything but): there is no `!` negation, use a negative lookahead.

### Naming rules

They define the repository name displayed in the Repos page (the card's title). A naming rule is always applied to the repository's name (the folder name, never the org) and has no target selector. Each rule has a search query and a replacement, a **text** (`$1`… are the query's groups), a **Local Image** (a file chosen with Browse, or its path) or a **Remote Image** (its `https://` address); images are png, jpg, gif, webp or svg, up to 1 MB. Rules apply in order, each on the result of the previous one, then dashes and underscores separate the words and each starts with a capital letter. The "Try a repository name" field shows the result.

For the repository `shop-checkout-payment-pay-landingpage`:

| Rules                                    | Displayed name                             |
| ---------------------------------------- | ------------------------------------------ |
| none                                     | Shop Checkout Payment Pay Landingpage      |
| `checkout-payment` → text `Pay`          | Shop Pay Pay Landingpage                   |
| `^shop-` → image `shop_icon_100x100.png` | _(image)_ Checkout Payment Pay Landingpage |
| both of the above, in that order         | _(image)_ Pay Pay Landingpage              |

A remote image is downloaded once and kept on the computer: showing it again, even after a restart, asks nothing to the network. A PNG or JPEG is resized to 88 pixels high before it is kept, the most a card title shows on a high density screen (smaller ones aren't enlarged; GIF, WebP and SVG images are kept as downloaded). A changed image behind the same address is only downloaded again with the rule's **Reload** button; if that fails, the image downloaded before is kept. The download waits at most 5 seconds, and a failed one is tried again after 5 minutes. Importing settings that hold remote images downloads them from their addresses.

An image that can't be read or downloaded shows as a `?` in the title. The search matches the displayed name without its images.

### Branch rules

They customize the branch name the cards show (the **Branch** attribute), exactly as naming rules do for the repository name: search queries (regular expressions) applied in order, each replaced by a text, a local image or a remote image. Unlike names, the branch is otherwise shown as it is (no word splitting, no capital letters). The "Try a branch name" field shows the result.

### Tags rules

Each rule has a search query, a **target** selector (what the query is tested on) and the tags, separated by commas, a match gives. The target is one of:

| Target          | The query is tested on                                                        |
| --------------- | ----------------------------------------------------------------------------- |
| Repo name       | The repository's folder name (default), for example `shop-checkout-web`.      |
| Org / repo name | The GitHub org and name, `example/shop-checkout-web`.                         |
| Org             | The GitHub org alone, `example`.                                              |
| Local path      | The repository's absolute local path, `/home/me/code/team/shop-checkout-web`. |
| Current branch  | The branch checked out, for example `feature/login` (empty when detached).    |

A repository without a GitHub remote has no org: `Org` is empty for it, and `Org / repo name` is its name alone. Every matching rule applies, so a repository can have tags from several rules. Tags show on the cards and feed the Tags filter.

#### Tag styles

Each tag a rule gives shows, on the rule's line right after its tags field, a chip with a **Style** button (a brush). By default a tag's background color is worked out from its name (the same name always gives the same color), its text is made readable on it, and it has no border. The button opens a dialog with the tag as it will show and:

- **Background color**, **Text color** and **Border color**, each with a color picker (the border color is the text's until you choose one).
- **Border size**, from 0 (no border) to 5 pixels.
- **Reset**, which brings back the default style.

Every change applies at once and is saved with the rules; **Done** or Escape closes the dialog. What you don't choose stays automatic. A tag given by several rules has one style, shown on the repository cards and the pull requests. Colors chosen before tags had styles are kept as background colors.

![The style dialog of a tag](../images/settings-tag-style.png)

Rules saved with the former "org/" checkbox keep their meaning (checked is `Org / repo name`).

#### Tag rules tester

**Try the tag rules**, below the tag rules, takes a target and a value and shows the tags the rules with that target give it.

Rules apply when the repositories are read: no need to inspect the repositories again after changing them.

## Repositories view styling configuration

**Settings → View → Repositories view styling configuration** defines the view configurations of the Repos page. Each has a **name**, a **font size** (8–32 px) and a **grid item min width** (160–800 px: the grid fits as many columns as it can). Before you define any, the only view is **Default**, made from the page's original style (16 px, 300 px). Exactly one view is the **default** (radio button): the page opens with it, and it can't be deleted while it is the default. A preset keeps the id of the view it uses; if that view is deleted later, the preset falls back to the default view. They are saved by themselves, once valid (every view named, the names different).

![Settings → View: the view configurations and the presets](../images/settings-view.png)

## Themes

### Set application themes

**Settings → Theme** changes the look of the application. Pick a theme from the gallery by clicking its name or its preview: it is applied at once and remembered for the next start. Each theme is previewed on a mock of the app, with made-up data, whose **Repos**, **Pull requests** and **Settings** buttons change the page shown.

![Settings → Theme: the gallery of themes](../images/settings-theme.png)

### Included themes

Grepo comes with a Light theme and the Catppuccin, Gruvbox, Nord and Tokyo Night families, each with its variants. **Catppuccin Mocha** is the default. Open a theme to see the application using it.

::: details Light

Dark text on light surfaces.

![The Repos page in Light](../images/theme-light.png)

:::

::: details Catppuccin Latte

Catppuccin’s light flavor.

![The Repos page in Catppuccin Latte](../images/theme-catppuccin-latte.png)

:::

::: details Catppuccin Frappé

Catppuccin’s lightest dark flavor.

![The Repos page in Catppuccin Frappé](../images/theme-catppuccin-frappe.png)

:::

::: details Catppuccin Macchiato

Catppuccin’s medium dark flavor.

![The Repos page in Catppuccin Macchiato](../images/theme-catppuccin-macchiato.png)

:::

::: details Catppuccin Mocha

Catppuccin’s darkest flavor. The default.

![The Repos page in Catppuccin Mocha](../images/theme-catppuccin-mocha.png)

:::

::: details Gruvbox Dark

Retro warm colors on charcoal.

![The Repos page in Gruvbox Dark](../images/theme-gruvbox-dark.png)

:::

::: details Gruvbox Light

Retro warm colors on cream.

![The Repos page in Gruvbox Light](../images/theme-gruvbox-light.png)

:::

::: details Gruvbox Material Dark

Gruvbox softened, on charcoal.

![The Repos page in Gruvbox Material Dark](../images/theme-gruvbox-material-dark.png)

:::

::: details Gruvbox Material Light

Gruvbox softened, on cream.

![The Repos page in Gruvbox Material Light](../images/theme-gruvbox-material-light.png)

:::

::: details Nord Polar Night

Arctic blues on dark slate.

![The Repos page in Nord Polar Night](../images/theme-nord-polar-night.png)

:::

::: details Nord Snow Storm

Arctic blues on snowy white.

![The Repos page in Nord Snow Storm](../images/theme-nord-snow-storm.png)

:::

::: details Nord Frost

Polar Night in colder blues.

![The Repos page in Nord Frost](../images/theme-nord-frost.png)

:::

::: details Nord Aurora

Polar Night led by the northern lights’ purple.

![The Repos page in Nord Aurora](../images/theme-nord-aurora.png)

:::

::: details Tokyo Night

Neon accents on deep navy.

![The Repos page in Tokyo Night](../images/theme-tokyo-night.png)

:::

::: details Tokyo Night Storm

Neon accents on a lighter navy.

![The Repos page in Tokyo Night Storm](../images/theme-tokyo-night-storm.png)

:::

::: details Tokyo Night Light

Muted accents on cool grey.

![The Repos page in Tokyo Night Light](../images/theme-tokyo-night-light.png)

:::

### Custom themes

**Create a theme** makes your own, starting from the values of the selected theme. Give it a name and set its colors in one of the two modes below. Beside the fields, the same preview as in the gallery follows every change: title bar, sidebar, scrollbar and page, hover and selected states included. When you change a color that the page shown doesn’t use, the preview moves to a page that does.

**Create theme** saves it and applies it. Your themes appear after the included ones, each with a **Delete** button (deleting the selected one brings back the default theme). A theme can't be edited: create a new one from it, then delete the old one. They can be [exported and imported](#import-and-export).

#### Basic mode

Choose the **color scheme** (light or dark), then set each variable with its **color picker**. The color scheme changes none of these colors: it sets how the controls drawn by the system look (checkboxes, radio buttons, drop-down lists), so choose the one matching your background. The preview's Settings page shows it.

![Creating a theme in basic mode: a color picker per variable, beside the preview](../images/settings-theme-form.png)

#### Advanced mode

Write the **CSS variables** in the text area, which starts with the current values. A mistake is said under the text area; you can create the theme, or go back to basic mode, once it is fixed.

![Creating a theme in advanced mode: the CSS variables and their documentation, beside the preview](../images/settings-theme-form-advanced.png)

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

## Import and export

**Settings → Import/Export** moves your configuration between computers or keeps a backup.

- **Export settings…** asks where to save, then writes a JSON file (named `grepo-settings-<date>-<time>.json` by default, for example `grepo-settings-20260131-090507.json`: the local date and time of the export, so successive exports don't overwrite each other) holding the **local repositories paths**, the **rules** (naming rules, tags rules and tag styles) and the **settings of the View tab** (the view styling configurations, with the default view, and the presets). It holds no secret: the GitHub token is never exported.
  The option **Include the settings based on local paths** (ticked by default) can be unticked to leave out what depends on the computer's own folders: the **local repositories paths** and the **tag rules tested on the local path**. Use it to share your rules and views with another computer. **Importing** such a file keeps that computer's own local repositories paths and its tag rules on the local path (they stay after the imported tag rules); the imported file's other settings replace the current ones.
  The option **Include the custom themes** (unticked by default) adds your [custom themes](#themes). **Importing** them **adds** them to yours: one whose name is already used gets a number suffix, such as `Mine (2)`.
- **Choose a file…** reads such a file and checks it, saying what it holds. Nothing changes until you click **Import and replace my settings**, because an import **replaces** the current paths, rules, views and presets. A file with an invalid part (a bad regular expression, a relative path, a duplicated view name…) or that isn't a Grepo file is refused whole, with the reason. The other tabs show the imported values right away.

![Settings → Import/Export](../images/settings-import-export.png)
