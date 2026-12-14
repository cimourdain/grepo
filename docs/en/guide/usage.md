# Usage

Set Grepo up once it is [installed](./install.md).

## First start

1. Open **Settings → General**.
2. Check the **Local repositories paths** (default `${HOME}`, your home folder: with no configuration yet, everything under it, up to three folders deep, is inspected. Narrow it to the folder holding your repositories to make the inspection faster). You can add several folders with **Add a path**; all are inspected together. Grepo looks for repositories up to three folders below it, so repositories grouped by team (`code/team/<repository>`) are found. `~`, `$HOME` and `${HOME}` are understood.
3. Click **Refresh** (under the paths). Run it again whenever you clone or remove a repository.

   ![Settings → General: the local repositories paths and the configuration path](./images/settings-general.png)

4. Open **Repos**.

Under **Updates**, **Check for new releases every (hours)** sets how often Grepo asks GitHub for a new release in the background (default 12, from 1 to 168; empty: never). It also checks when it starts.

The **Local configuration path** (default `${HOME}/.config/grepo`) is where Grepo saves `settings.json`, `repositories.json`, `presets.json` and the git profiles (`git-profiles.json`). Choosing another folder copies the existing files there (without overwriting files it already holds). The choice itself is remembered in `location.json` of the default folder.

Settings has no Save button: each form saves **by itself**, a moment after you stop typing, once what you typed is valid. A line under the form says "Saved.", or "Not saved yet: …" with the reason when an input is invalid (nothing is saved until it is fixed). The configuration path is the one exception to the pause: it is saved when you leave its field or press Enter, because saving moves the configuration to the new folder.

## What next

The features are described page by page:

- [Repositories](./features/repositories.md): the search, filters, sort, views, actions and presets;
- [Pull Requests](./features/pull-requests.md): the pull requests of your git profiles (GitHub, GitLab, Gitea);
- [Settings](./features/settings/index.md): the local folders, the git profiles, the tools, the rules, views, themes, updates, import and export;
- [About](./features/about.md): the version and the links to the repository and the documentation.
