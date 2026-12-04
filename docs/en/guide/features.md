# Grepo features

What Grepo does, page by page. It runs on Linux, Windows and macOS. To install it, see the [install guide](./install.md); to set it up, see [Usage](./usage.md).

## Repos

Each card shows the **displayed name** as its title (dashes and underscores become spaces: `shop-checkout_payment` → _Shop Checkout Payment_, and the [naming rules](#settings-repos-rules) can replace parts of it), its **tags**, optionally two lines, the **org** and the **name** (both from the GitHub remote; without one, the org shows `—` and the name is the folder name; hidden by default, see the View menu), and the **local path**, shown without the local repositories path of the settings (`/home/me/code/team/api` under `/home/me/code` shows as `team/api`; with several paths, the one containing the repository is stripped; hover for the full path).

![The Repos page: one card per repository, with its tags](./images/repos-grid.png)

### Filter

The button before the search field switches between two **search modes** and shows the one in use. Each mode keeps its own text while you stay on the page.

#### Regular expression

The default mode (the _regex_ icon). The search field filters on the displayed name, the real name and the folder name, case-insensitively, as a **regular expression**: `^shop-.*-(web|bff)$`, `pay|pricing`. An invalid expression is flagged and filters nothing.

![The search field filtering on the regular expression pay|pricing](./images/repos-search.png)

#### Lazy search

The microscope icon. Paste any text, on as many lines as you like, such as the description of a ticket: the page shows the repositories it refers to, case-insensitively.

| In the text                                                               | Repositories shown                                                                 |
| ------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| A GitHub link or git address (repository, pull request, file, clone URL…) | The one of that org and name                                                       |
| A CircleCI link to a pipeline, workflow or job, with any query arguments  | The one of that org and name (nothing else in the link counts, such as the branch) |
| `org/name`, with the org of one of your repositories                      | The one of that org and name                                                       |
| A name alone (the GitHub name or the folder's)                            | Every repository of that name, whatever its org                                    |

The path of a link to another site is read too, not its query arguments. A repository named like a common word (`tools`, `docs`) is shown whenever the text uses that word. References to repositories you haven't cloned are ignored, as are CircleCI links that identify the project by identifiers instead of its org and name (`app.circleci.com/pipelines/circleci/<id>/<id>`). The other filters still apply to the result.

![The lazy search showing the repositories a pasted ticket refers to](./images/repos-lazy-search.png)

### Org and tags filters

The funnel icon (placed with the sort and eye icons right before the preset buttons) opens the **Filter** popover, with three sections, **Org** (every org some repository belongs to), **Tags** (every tag some repository has) and **Pull requests** (a **Min** and a **Max** count of pull requests from the last background fetch, both optional and inclusive: `Min` 1 keeps the repositories with pull requests). Each entry is a tri-state checkbox: click once to show only repositories with that tag (green tick), twice to hide them (red cross), a third time to unset it. With several entries shown in a section, a repository passes when it matches at least one of them; the sections all have to pass. The icon turns red while a filter is set.

![The Filter popover: orgs and tags, with the example org and the backend tag shown, the mobile tag hidden](./images/repos-filter.png)

### Sort menu

The up and down arrows icon, between the filter and the eye, opens the **Sort** menu. Repositories are sorted by **Name** (the displayed name) in ascending order by default. Each attribute, **Name** and **Pull request count**, has a checkbox to use it, a direction button (A → Z / Z → A, Fewest first / Most first) and ↑ / ↓ buttons to move it earlier or later: the first checked attribute decides, the next ones break its ties. A preset keeps the sort order, a preset saved before the sort existed sorts by name.

### View menu

The eye icon next to the filter opens the **View** menu:

- **View configuration**: switch to another view defined in [Settings → View](#settings-repositories-view-styling-configuration) (font size and grid item minimum width). The page opens on the default view.
- **Attributes**: show or hide the **Org**, **Name**, **Branch**, **Tags** and **Buttons** of every card (the title and the path always show). **Org**, **Name** and **Branch** (the repository's current branch) are hidden by default; it is read from the repository itself (its `.git/HEAD`) each time the page loads, `—` when HEAD is detached.

![The View menu: view configuration and card attributes](./images/repos-view.png)

### Actions

The toolbar above the cards is in two columns. On the left, aligned to the left, a fixed 65% of the page width: the search mode button and the search, the **Select All** link, then, only while at least one repository is selected, the selected count, the **action menu** ("Open in Github", "Open in Circleci", "Open in VSCode", "Open in All") and the **Run** button. On the right, aligned to the right: the **Filter**, **Sort** and **View** menus, then the preset buttons.

Each card has the buttons **Github**, **Circleci**, **VSCode** and **All** for that repository only. To act on several, tick their checkboxes (the **Select All** link selects every displayed repository, and reads **Unselect all** as soon as any is selected: one click unselects them all), choose the action in the menu and click **Run**.

| Action   | What it does                                                                                                                                                                     |
| -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Github   | Opens the repository's GitHub page, built from the `origin` remote of its `.git/config` (`https://github.com/<org>/<name>`).                                                     |
| Circleci | When a `.circleci/` folder is at the repository's root, opens `https://app.circleci.com/pipelines/github/<org>/<name>`.                                                          |
| VSCode   | Writes a temporary `.code-workspace` file listing the repositories (one window for all) with a random `workbench.colorCustomizations` title bar color, and opens it with `code`. |
| All      | The three above.                                                                                                                                                                 |

While you are logged in to GitHub (Settings → Github), each card whose repository has a GitHub remote has one more button after **All**, with a git merge icon: it lists the pull requests that the **last background fetch** (see [Pull Request settings](#pull-request)) found in that repository (nothing is asked to GitHub: it reads the saved result) under the buttons, as links (`#number title`, with a _draft_ mark) opening in your browser. The card also shows their count as a tag (`2 PRs`, light yellow with black text), before the other tags, while the **Tags** attribute is shown; it isn't part of the Tags filter. Click it again to hide the list.

A repository an action can't apply to (no GitHub remote, no `.circleci/`) is skipped and listed under the toolbar, as is any failure. VSCode needs the `code` command in the `PATH`.

![Three repositories selected, with the Open in VSCode action ready to run](./images/repos-actions.png)

### Presets

The Repos page keeps **its own** search, filters, view and shown attributes: opening a preset's page (from the sidebar) shows the preset's, never touches the Repos page's, and coming back to Repos gives yours back (as long as the window stays open). Changes made while visiting a preset aren't saved, unless you update the preset.

On the Repos page itself (not a preset's page), a **broom** icon after the floppy disk (**Reset**) clears the search and every filter, restores the default sort order (by name), the default view configuration and the default attributes. The preset buttons are icons next to the Filter and View menus: the floppy disk (**Save preset**) names the current search (with its mode), org filter, tag filter, pull request count filter, sort order, view configuration and shown attributes as a preset, which then appears under Repos in the sidebar. A preset's page opens with all of those; the floppy disk again (**Update preset**) replaces them with the current ones and the bin (**Delete preset**) removes it, after a confirmation.

![Naming a preset with the floppy disk icon](./images/repos-save-preset.png)

![A preset's page, opened from the sidebar with its own filters and view](./images/repos-preset.png)

## Github → Pull Requests

While you are logged in to GitHub (Settings → Github), the sidebar shows a **Github** entry (GitHub icon) with a **Pull Requests** page under it. The page searches GitHub with a query you can edit (the same syntax as the website's search, `AND`, `OR` and parentheses included), starting with:

```text
is:pr (review-requested:@me OR author:@me) state:open archived:false sort:updated-desc -draft:true status:success -review:approved
```

The page **opens on the saved result of the background fetch** (see [Pull Request settings](#pull-request)), with its query in the field; nothing is asked to GitHub until you click **Search**, which runs the query typed and shows its result without saving it.

**Search** runs the query typed, **Default query** goes back to the one above. The first 50 results are listed, each with:

- the pull request's **title**, a link to it, with a _draft_ mark when it is one;
- its **status**, the state of the last commit's checks (Success, Failure, Pending, Error, or No checks);
- its **number** (`#123`), right after the title, then its **author**;
- its **repository**, a link to the repository's home page, named by the naming rules of Settings → Rules (as on the Repos page), followed by the tags the tag rules give it (for a repository that isn't in the local library the rules see its name and org, but no path or branch);
- when the repository is in the local repositories library, a **Circleci** button (if it has a `.circleci/` folder) and a **VSCode** button, which do what the Repos page's buttons do.

A search of this page is not saved: the pull requests the Repos page uses come from the background fetch of the Github settings. A failed search shows GitHub's reason (for example a token without the `repo` scope). The query isn't saved: the page starts on the default one each time.

## Settings

### Settings: General

**Settings → General** tells Grepo where your repositories are and where it keeps its own files. It has three sections:

- **Local repositories**: the folders inspected recursively (up to three folders deep) to identify the git repositories of this computer. Add several with **Add a path**; the **Refresh** button inspects them again, to run whenever you clone or remove a repository. Narrowing the paths to the folder holding your repositories makes the inspection faster.
- **Configuration**: the local configuration path, the folder where Grepo saves its settings, rules, views and presets. Choosing another folder copies the existing files there.
- **Updates**: **Check for new releases every (hours)**, how often Grepo asks GitHub for a [new release](#about) in the background: 12 by default, from 1 to 168; empty means never. It also checks when it starts.

![Settings → General](./images/settings-general.png)

### Settings: GitHub

**Settings → Github** logs in with a personal access token (the `repo` scope gives access to private repositories). Once logged in, it shows, in this order, the sections below. Logging out forgets the token and what was saved from GitHub.

#### Organizations and teams

The organizations you belong to, each with your teams in it, as nested checkboxes. Everything starts enabled; a disabled organization (and so its teams) or team is left out below. The account is inspected on its own the first time, and **Refresh organizations and teams** inspects it again. Listing teams needs the `read:org` scope on the token. For an organization that uses SAML single sign-on, the token must also be authorized for it (github.com/settings/tokens → the token → **Configure SSO**): otherwise GitHub silently leaves that organization's teams out, and Grepo shows a warning naming the organization.

#### Pull request

**Settings → Github → Pull Request** sets the **background fetch** of the pull requests the Repos page shows (their count tag and their links):

- **Background fetch query**: the GitHub search the fetch runs, `AND`, `OR` and parentheses included. It starts as the default query of the Pull Requests page. Saved by itself once valid.
- **Auto Refresh frequency** (minutes, 1 to 1440): how often the fetch runs by itself. Empty (the default): never; the pull requests are then only fetched with the button below. When set, the fetch also runs when Grepo starts and when you log in.
- **Force refresh**: fetches now, with the saved query. The line next to it says when the last fetch was and how many pull requests it found, and a failure says why. The failed fetch keeps the previous result.

When a fetch finds pull requests that the previous one didn't have, Grepo shows a **system notification** ("3 new pull requests in example/api, …"). Clicking it brings the window forward and opens the Repos page showing only the repositories of the new pull requests, with the other filters cleared and a **Show all** button above the grid to go back. The first fetch ever sends no notification (everything would be new), and neither does a system without notifications.

Each fetch replaces the previous result, saved locally (`github-pull-requests.json`; logging out clears it). The fetch keeps the first 50 results. The Pull Requests page runs its own searches and saves nothing.

#### Repositories

**Inspect repositories** lists the repositories of which an enabled team is a **code owner**, that is, named (`@org/team`) in its CODEOWNERS file (`.github/CODEOWNERS`, `CODEOWNERS` or `docs/CODEOWNERS`, in GitHub's order). To keep the number of requests low, only the repositories an enabled team has access to are checked (a team can only own code in a repository it has access to), and archived repositories are left out. Each repository is marked:

- **cloned**: a repository of the Local repositories path has its GitHub remote (the local folders are read again at each inspection); its local path shows;
- **missing**: not found locally, with its own **folder field** (it suggests your local repositories paths) and a **Clone** button. It runs `git clone` over SSH (`git@github.com:org/name.git`, with your own SSH keys: the token isn't used) into `<folder>/<name>`. The folder is optional: empty, the first Local repositories path is used. A repository cloned into a folder outside the local repositories paths stays "cloned" as long as that folder is a git clone. The folder must not exist yet, and the repository then shows as cloned.

The result of the last inspection is **saved locally** (`github-repositories.json`) and shown again when you open the tab, brought up to date with the local repositories; click **Inspect repositories** to ask GitHub again. Logging out forgets it.

![Settings → Github: the organizations and teams, then the repositories found, cloned or missing](./images/settings-github.png)

![The repositories inspection: cloned and missing repositories, with their folder field and Clone button](./images/settings-github-repositories.png)

### Settings: Repos rules

**Settings → Rules** has two sections, naming rules and tags rules, saved by themselves once valid. Search queries are regular expressions, case-insensitive; an invalid one is outlined in red and refused on save.

![Settings → Rules: naming rules, tags rules and the naming test field](./images/settings-rules.png)

#### Regular expressions

Every search query of the Rules tab is a JavaScript regular expression, case-insensitive and matching anywhere in the text. An information block at the top of the tab gives examples: `shop` (contains), `^shop` (starts with), `-web$` (ends with), `^(main|master)$` (exactly), and `^(?!(main|master)$)` (anything but): there is no `!` negation, use a negative lookahead.

#### Naming rules

They define the repository name displayed in the Repos page (the card's title). A naming rule is always applied to the repository's name (the folder name, never the org) and has no target selector. Each rule has a search query and a replacement, a **text** (`$1`… are the query's groups), a **Local Image** (a file chosen with Browse, or its path) or a **Remote Image** (its `https://` address); images are png, jpg, gif, webp or svg, up to 1 MB. Rules apply in order, each on the result of the previous one, then dashes and underscores separate the words and each starts with a capital letter. The "Try a repository name" field shows the result.

For the repository `shop-checkout-payment-pay-landingpage`:

| Rules                                    | Displayed name                             |
| ---------------------------------------- | ------------------------------------------ |
| none                                     | Shop Checkout Payment Pay Landingpage      |
| `checkout-payment` → text `Pay`          | Shop Pay Pay Landingpage                   |
| `^shop-` → image `shop_icon_100x100.png` | _(image)_ Checkout Payment Pay Landingpage |
| both of the above, in that order         | _(image)_ Pay Pay Landingpage              |

A remote image is downloaded once and kept on the computer: showing it again, even after a restart, asks nothing to the network. A PNG or JPEG is resized to 88 pixels high before it is kept, the most a card title shows on a high density screen (smaller ones aren't enlarged; GIF, WebP and SVG images are kept as downloaded). A changed image behind the same address is only downloaded again with the rule's **Reload** button; if that fails, the image downloaded before is kept. The download waits at most 5 seconds, and a failed one is tried again after 5 minutes. Importing settings that hold remote images downloads them from their addresses.

An image that can't be read or downloaded shows as a `?` in the title. Filtering matches the displayed name without its images.

#### Branch rules

They customize the branch name the cards show (the **Branch** attribute), exactly as naming rules do for the repository name: search queries (regular expressions) applied in order, each replaced by a text, a local image or a remote image. Unlike names, the branch is otherwise shown as it is (no word splitting, no capital letters). The "Try a branch name" field shows the result.

#### Tags rules

Each rule has a search query, a **target** selector (what the query is tested on) and the tags, separated by commas, a match gives. The target is one of:

| Target          | The query is tested on                                                        |
| --------------- | ----------------------------------------------------------------------------- |
| Repo name       | The repository's folder name (default), for example `shop-checkout-web`.      |
| Org / repo name | The GitHub org and name, `example/shop-checkout-web`.                         |
| Org             | The GitHub org alone, `example`.                                              |
| Local path      | The repository's absolute local path, `/home/me/code/team/shop-checkout-web`. |
| Current branch  | The branch checked out, for example `feature/login` (empty when detached).    |

A repository without a GitHub remote has no org: `Org` is empty for it, and `Org / repo name` is its name alone. Every matching rule applies, so a repository can have tags from several rules. Tags show on the cards and feed the Tags filter.

##### Tag styles

Each tag a rule gives shows, on the rule's line right after its tags field, a chip with a **Style** button (a brush). By default a tag's background color is worked out from its name (the same name always gives the same color), its text is made readable on it, and it has no border. The button opens a dialog with the tag as it will show and:

- **Background color**, **Text color** and **Border color**, each with a color picker (the border color is the text's until you choose one).
- **Border size**, from 0 (no border) to 5 pixels.
- **Reset**, which brings back the default style.

Every change applies at once and is saved with the rules; **Done** or Escape closes the dialog. What you don't choose stays automatic. A tag given by several rules has one style, shown on the repository cards and the pull requests. Colors chosen before tags had styles are kept as background colors.

![The style dialog of a tag](./images/settings-tag-style.png)

Rules saved with the former "org/" checkbox keep their meaning (checked is `Org / repo name`).

##### Tag rules tester

**Try the tag rules**, below the tag rules, takes a target and a value and shows the tags the rules with that target give it.

Rules apply when the repositories are read: no need to inspect the repositories again after changing them.

### Settings: Repositories view styling configuration

**Settings → View → Repositories view styling configuration** defines the view configurations of the Repos page. Each has a **name**, a **font size** (8–32 px) and a **grid item min width** (160–800 px: the grid fits as many columns as it can). Before you define any, the only view is **Default**, made from the page's original style (16 px, 300 px). Exactly one view is the **default** (radio button): the page opens with it, and it can't be deleted while it is the default. A preset keeps the id of the view it uses; if that view is deleted later, the preset falls back to the default view. They are saved by themselves, once valid (every view named, the names different).

![Settings → View: the view configurations and the presets](./images/settings-view.png)

### Settings: Themes

**Settings → Theme** changes the look of the application. Pick one of the included themes (Light, Catppuccin, Gruvbox, Nord and Tokyo Night families, each with its variants) from the gallery: it is applied at once and remembered for the next start. Each theme is previewed on a mock of the app, with made-up data, whose **Repos**, **Pull requests** and **Settings** buttons change the page shown; click the theme's name or its preview to choose it.

![Settings → Theme: the gallery of included themes](./images/settings-theme.png)

**Create a theme** makes your own, starting from the values of the selected theme. Give it a name and set its colors in one of two modes:

- **Basic**: a color scheme (light or dark) and a color picker per variable. The color scheme changes none of these colors: it sets how the controls drawn by the system look (checkboxes, radio buttons, drop-down lists), so choose the one matching your background. The Settings page preview shows it.
- **Advanced**: the CSS variables written in a text area, with the collapsible **Available variables** documentation. Colors are hex or `rgb()` / `rgba()`; a variable you remove keeps its starting value. A mistake is said under the text area, and you can create the theme or go back to Basic once it is fixed.

Beside the fields, the same preview as in the gallery follows every change: title bar, sidebar, scrollbar and page, hover and selected states included. When you change a color that the page shown doesn’t use, the preview moves to a page that does. **Create theme** saves it and applies it. Your themes appear after the included ones, each with a **Delete** button (deleting the selected one brings back the default theme). A theme can't be edited: create a new one from it, then delete the old one.

![Creating a custom theme](./images/settings-theme-form.png)

The application with the **Catppuccin Mocha** theme:

![The app in Catppuccin Mocha](./images/theme-catppuccin.png)

The application with the **Gruvbox Dark** theme:

![The app in Gruvbox Dark](./images/theme-gruvbox.png)

The application with the **Nord Polar Night** theme:

![The app in Nord Polar Night](./images/theme-nord.png)

### Settings: Import and export

**Settings → Import/Export** moves your configuration between computers or keeps a backup.

- **Export settings…** asks where to save, then writes a JSON file (named `grepo-settings-<date>-<time>.json` by default, for example `grepo-settings-20260131-090507.json`: the local date and time of the export, so successive exports don't overwrite each other) holding the **local repositories paths**, the **rules** (naming rules, tags rules and tag styles) and the **settings of the View tab** (the view styling configurations, with the default view, and the presets). It holds no secret: the GitHub token is never exported.
  The option **Include the settings based on local paths** (ticked by default) can be unticked to leave out what depends on the computer's own folders: the **local repositories paths** and the **tag rules tested on the local path**. Use it to share your rules and views with another computer. **Importing** such a file keeps that computer's own local repositories paths and its tag rules on the local path (they stay after the imported tag rules); the imported file's other settings replace the current ones.
  The option **Include the custom themes** (unticked by default) adds your [custom themes](#settings-themes). **Importing** them **adds** them to yours: one whose name is already used gets a number suffix, such as `Mine (2)`.
- **Choose a file…** reads such a file and checks it, saying what it holds. Nothing changes until you click **Import and replace my settings**, because an import **replaces** the current paths, rules, views and presets. A file with an invalid part (a bad regular expression, a relative path, a duplicated view name…) or that isn't a Grepo file is refused whole, with the reason. The other tabs show the imported values right away.

![Settings → Import/Export](./images/settings-import-export.png)

## About

The **About** entry, after Settings in the sidebar, shows the application's name and version.

**Check for updates** asks GitHub whether a newer release exists. Grepo also checks by itself, when it starts and then every 12 hours (see [Settings → General](#settings-general)). While a newer release is known, an **update** tag follows **About** in the sidebar, and the page shows the release without asking again. When there is one:

- the **Linux AppImage** and the **Windows installed app** offer **Update and restart**: the release is downloaded, installed over the current version, and Grepo starts again. Your settings are kept. The AppImage must be in a folder you can write to;
- other builds (the **macOS app**, the Windows portable executable, a build from the sources) can't replace themselves: use **See the release** to download the new version.

Releases up to 0.2.0 have no such button: install the first release that has it by hand.

![The About page](./images/about.png)
