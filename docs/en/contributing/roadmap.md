# Roadmap

What may come next in Grepo. The items are ideas, not commitments; the first is the priority, the others aren't in a strict order.

## 1. GitLab and Gitea, as GitHub is

[Git profiles](../guide/features/settings.md#git) of GitLab and Gitea can log in, but only GitHub profiles fetch data. Support, for them:

- the organizations (groups), teams and repositories, and **cloning** the missing repositories;
- **fetching the pull requests** (merge requests), in the background and on their profile page;
- a **search query** on the profile page of a GitLab or Gitea profile (it exists for GitHub only).

## 2. GitHub Enterprise

Git profiles of GitHub only use github.com: let a GitHub profile have its own host (GitHub Enterprise Server).

## 3. Status of your pull requests' GitHub Actions

Show, in the repositories view, the **GitHub Actions status and alerts** (running, passed, failed) of the open pull requests you own, next to the pull requests list a card already offers.

## 4. Other CI providers

Jenkins and others: Settings to define the provider, and **Open CI** buttons that open the repository's pipelines.
