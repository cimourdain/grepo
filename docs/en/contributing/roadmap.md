# Roadmap

What may come next in Grepo. The items are ideas, not commitments, and aren't in a strict order of priority.

## 1. Current branch in the repositories view

Show the **current branch** of each local repository on its card, read from the repository itself, so a glance at the Repos page tells which branch every repository is on.

## 2. Status of your pull requests' GitHub Actions

Show, in the repositories view, the **GitHub Actions status and alerts** (running, passed, failed) of the open pull requests you own, next to the pull requests list a card already offers.

## 3. Other code editors

Grepo opens repositories in VS Code only. Support other editors:

- a **Settings** section to manage the commands used to open a repository in a code editor;
- an **Open in Editor** button for each configured editor, on the cards and in the action menu.

## 4. Other remote providers

Grepo knows GitHub and CircleCI only. Support other providers, each with a Settings section and buttons that open the repository's URL:

### 4.1. Other git providers

GitLab, Gitea and others: Settings to define the provider, and **Open repository** buttons built from the repository's remote.

### 4.2. Other CI providers

Jenkins and others: Settings to define the provider, and **Open CI** buttons that open the repository's pipelines.
