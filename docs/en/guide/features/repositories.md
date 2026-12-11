# Repositories

The **Repos** page lists the repositories of your computer. Grepo runs on Linux, Windows and macOS: to install it, see the [install guide](../install.md); to set it up, see [Usage](../usage.md).

Each card shows the **displayed name** as its title (dashes and underscores become spaces: `shop-checkout_payment` → _Shop Checkout Payment_, and the [naming rules](./settings.md#repos-rules) can replace parts of it), its **tags**, optionally two lines, the **org** and the **name** (both from the GitHub remote; without one, the org shows `—` and the name is the folder name; hidden by default, see the View menu), and the **local path**, shown without the local repositories path of the settings (`/home/me/code/team/api` under `/home/me/code` shows as `team/api`; with several paths, the one containing the repository is stripped; hover for the full path).

![The Repos page: one card per repository, with its tags](../images/repos-grid.png)

## Search

The button before the search field switches between two **search modes** and shows the one in use. Each mode keeps its own text while you stay on the page.

### Regular expression

The default mode (the _regex_ icon). The search field searches the displayed name, the real name and the folder name, case-insensitively, as a **regular expression**: `^shop-.*-(web|bff)$`, `pay|pricing`. An invalid expression is flagged and every repository stays shown.

![The search field with the regular expression pay|pricing](../images/repos-search.png)

### Lazy search

The microscope icon. Paste any text, on as many lines as you like, such as the description of a ticket: the page shows the repositories it refers to, case-insensitively.

| In the text                                                               | Repositories shown                                                                 |
| ------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| A GitHub link or git address (repository, pull request, file, clone URL…) | The one of that org and name                                                       |
| A CircleCI link to a pipeline, workflow or job, with any query arguments  | The one of that org and name (nothing else in the link counts, such as the branch) |
| `org/name`, with the org of one of your repositories                      | The one of that org and name                                                       |
| A name alone (the GitHub name or the folder's)                            | Every repository of that name, whatever its org                                    |

The path of a link to another site is read too, not its query arguments. A repository named like a common word (`tools`, `docs`) is shown whenever the text uses that word. References to repositories you haven't cloned are ignored, as are CircleCI links that identify the project by identifiers instead of its org and name (`app.circleci.com/pipelines/circleci/<id>/<id>`). The [filters](#filters) apply to the result too.

![The lazy search showing the repositories a pasted ticket refers to](../images/repos-lazy-search.png)

## Filters

The funnel icon (placed with the sort and eye icons right before the preset buttons) opens the **Filter** popover, with three sections, **Org** (every org some repository belongs to), **Tags** (every tag some repository has) and **Pull requests** (a **Min** and a **Max** count of pull requests from the last background fetch, both optional and inclusive: `Min` 1 keeps the repositories with pull requests). Each entry is a tri-state checkbox: click once to show only repositories with that tag (green tick), twice to hide them (red cross), a third time to unset it. With several entries shown in a section, a repository passes when it matches at least one of them; the sections all have to pass. The icon turns red while a filter is set.

![The Filter popover: orgs and tags, with the example org and the backend tag shown, the mobile tag hidden](../images/repos-filter.png)

## Sort menu

The up and down arrows icon, between the filter and the eye, opens the **Sort** menu. Repositories are sorted by **Name** (the displayed name) in ascending order by default. Each attribute, **Name** and **Pull request count**, has a checkbox to use it, a direction button (A → Z / Z → A, Fewest first / Most first) and ↑ / ↓ buttons to move it earlier or later: the first checked attribute decides, the next ones break its ties. A preset keeps the sort order, a preset saved before the sort existed sorts by name.

## View menu

The eye icon next to the filter opens the **View** menu:

- **View configuration**: switch to another view defined in [Settings → View](./settings.md#repositories-view-styling-configuration) (font size and grid item minimum width). The page opens on the default view.
- **Attributes**: show or hide the **Org**, **Name**, **Branch**, **Tags** and **Buttons** of every card (the title and the path always show). **Org**, **Name** and **Branch** (the repository's current branch) are hidden by default; it is read from the repository itself (its `.git/HEAD`) each time the page loads, `—` when HEAD is detached.

![The View menu: view configuration and card attributes](../images/repos-view.png)

## Actions

The toolbar above the cards is in two columns. On the left, aligned to the left, a fixed 65% of the page width: the search mode button and the search, the **Select All** link, then, only while at least one repository is selected, the selected count, the **action menu** ("Open in Git provider", "Open in Circleci", "Open in VS Code", one "Open in …" per custom tool, "Open in All") and the **Run** button. On the right, aligned to the right: the **Filter**, **Sort** and **View** menus, then the preset buttons.

Each card has, for that repository only, the buttons **Git provider** and **Circleci** (icons: the Git provider one shows the icon of GitHub, GitLab or Gitea, found from the `origin` remote, and a git icon for another host), one button per enabled [tool](./settings.md#tools) (the **VS Code** icon, then the icon of each custom tool, or a terminal without one) and **All**. Hover a button to read its name. To act on several, tick their checkboxes (the **Select All** link selects every displayed repository, and reads **Unselect all** as soon as any is selected: one click unselects them all), choose the action in the menu and click **Run**.

| Action        | What it does                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Git provider  | Opens the repository's page on its git provider, built from the `origin` remote of its `.git/config`: `https://<host>/<path>` (for example `https://github.com/<org>/<name>`, `https://gitlab.com/<group>/<subgroup>/<name>`), whatever the form of the remote (`git@host:path.git`, `https://…`, `ssh://…`; the port is dropped). The provider is identified from the host (`github`, `gitlab`, `gitea`, Forgejo or Codeberg in it); another host gets the same page and a git icon. Without a remote, it is skipped. |
| Circleci      | When a `.circleci/` folder is at the repository's root, opens `https://app.circleci.com/pipelines/github/<org>/<name>`.                                                                                                                                                                                                                                                                                                                                                                                                |
| VS Code       | Opens the repositories with the `code` command, as [Settings → Tools](./settings.md#tools) tells: by default one repository opens in a plain window and several open together in one window, through a temporary `.code-workspace` file with a random `workbench.colorCustomizations` title bar color.                                                                                                                                                                                                                 |
| A custom tool | Runs the tool's command in the folder of each repository, once per repository.                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| All           | Git provider, Circleci and every enabled tool.                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |

While you are logged in to GitHub (Settings → Git → Github), each card whose repository has a GitHub remote has one more button after **All**, with a git merge icon: it lists the pull requests that the **last background fetch** (see [Pull Request settings](./settings.md#pull-request)) found in that repository (nothing is asked to GitHub: it reads the saved result) under the buttons, as links (`#number title`, with a _draft_ mark) opening in your browser. The card also shows their count as a tag (`2 PRs`, light yellow with black text), before the other tags, while the **Tags** attribute is shown; it isn't part of the Tags filter. Click it again to hide the list.

A repository an action can't apply to (no GitHub remote, no `.circleci/`) is skipped and listed under the toolbar, as is any failure. VS Code needs the `code` command in the `PATH`.

![Three repositories selected, with the Open in VS Code action ready to run](../images/repos-actions.png)

## Presets

The Repos page keeps **its own** search, filters, view and shown attributes: opening a preset's page (from the sidebar) shows the preset's, never touches the Repos page's, and coming back to Repos gives yours back (as long as the window stays open). Changes made while visiting a preset aren't saved, unless you update the preset.

On the Repos page itself (not a preset's page), a **broom** icon after the floppy disk (**Reset**) clears the search and every filter, restores the default sort order (by name), the default view configuration and the default attributes. The preset buttons are icons next to the Filter and View menus: the floppy disk (**Save preset**) names the current search (with its mode), org filter, tag filter, pull request count filter, sort order, view configuration and shown attributes as a preset, which then appears under Repos in the sidebar. A preset's page opens with all of those; the floppy disk again (**Update preset**) replaces them with the current ones and the bin (**Delete preset**) removes it, after a confirmation.

![Naming a preset with the floppy disk icon](../images/repos-save-preset.png)

![A preset's page, opened from the sidebar with its own filters and view](../images/repos-preset.png)
