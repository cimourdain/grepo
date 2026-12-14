# Git

The **Settings → Git** section manages **git profiles**: your accounts on git services, as many as you want (a work and a personal GitHub, a GitLab, a Gitea…).

**Add a git profile**, the form before the tabs, takes a **Service** (GitHub, GitLab or Gitea), a **Profile name** (unique, up to 40 characters) and, for GitLab and Gitea, an optional **Host** for a self-hosted server (`git.example.org`; `gitlab.com` and `gitea.com` by default). GitHub is always github.com (GitHub Enterprise is a future improvement).

Below it, **one tab per profile**, named with its service's icon and the profile name. A tab logs in with a personal access token (GitHub: the `repo` scope gives access to private repositories; GitLab: `read_api`; Gitea: a token with read access), and **Delete the profile** removes it with everything saved for it. Logging out forgets the token and what was saved from the service.

Once logged in, a **GitHub** profile shows, in this order, the sections below. For **GitLab and Gitea** profiles the login works, and a profile logged in appears in the sidebar and the Pull Requests menu, but listing organizations, teams and repositories, cloning and fetching pull requests are **future improvements**. A profile that existed before profiles (the former Github tab) becomes the profile **GitHub** and keeps its token and data.

## Several profiles

Each profile is independent: its own login, its own organizations and teams, its own repositories and its own background fetch of pull requests. Here a **Work** and a **Personal** GitHub profile, a **GitLab** one and a **Gitea** on a self-hosted server live side by side. Every logged-in profile also has its entry in the sidebar, under **Git**, for its own pull requests (the **Pull Requests** entry above them gathers all of them).

The **Work** profile, selected in the first screenshot below, is on GitHub with two organizations. The **Personal** profile is another GitHub account: its organizations, teams and enabled choices are its own.

![The Personal GitHub profile, with its own organizations and teams, beside the Work profile's tab](../../images/settings-git-personal.png)

A **GitLab** profile logs in the same way and shows in the sidebar, but what GitLab holds can't be fetched yet (see the [roadmap](../../../contributing/roadmap.md)):

![A logged-in GitLab profile](../../images/settings-git-gitlab.png)

A profile that isn't logged in asks for a token. Here the **Gitea** profile has a **Host** of its own (`git.example.org`), and **Delete the profile** removes it:

![A Gitea profile on a self-hosted server, not logged in yet: the token field](../../images/settings-git-login.png)

## Organizations and teams

**Include my personal repositories** comes first, checked by default: the repositories you own yourself, outside any organization. When it is checked, the repositories inspection below also lists them (shown as _personal_, as no team owns them), and the [pull requests](#pull-request) of your own repositories are kept by the background fetch. Unchecked, they are left out of both. It is saved at once, and applies to the next inspection and the next fetch.

The organizations you belong to, each with your teams in it, as nested checkboxes. Everything starts enabled; a disabled organization (and so its teams) or team is left out below. The account is inspected on its own the first time, and **Refresh organizations and teams** inspects it again. Listing teams needs the `read:org` scope on the token. For an organization that uses SAML single sign-on, the token must also be authorized for it (github.com/settings/tokens → the token → **Configure SSO**): otherwise GitHub silently leaves that organization's teams out, and Grepo shows a warning naming the organization.

## Pull request

**Settings → Git → a GitHub profile → Pull Request** sets the **background fetch** of the pull requests the Repos page shows (their count tag and their links):

- **Background fetch query**: the GitHub search the fetch runs, `AND`, `OR` and parentheses included. It starts as the default query of the Pull Requests page. Saved by itself once valid.
- **Auto Refresh frequency** (minutes, 1 to 1440): how often the fetch runs by itself. Empty (the default): never; the pull requests are then only fetched with the button below. When set, the fetch also runs when Grepo starts and when you log in.
- **Force refresh**: fetches now, with the saved query. The line next to it says when the last fetch was and how many pull requests it found, and a failure says why. The failed fetch keeps the previous result.

When [**Include my personal repositories**](#organizations-and-teams) is unchecked, the pull requests of the repositories you own yourself (those whose owner is your account) are removed from the result of each fetch, whatever the query finds; they aren't counted either.

When a fetch finds pull requests that the previous one didn't have, Grepo shows a **system notification** ("3 new pull requests in example/api, …"). Clicking it brings the window forward and opens the Repos page showing only the repositories of the new pull requests, with the other filters cleared and a **Show all** button above the grid to go back. The first fetch ever sends no notification (everything would be new), and neither does a system without notifications.

Each fetch replaces the previous result, saved locally (`github-pull-requests.json` for the first profile, `git-<id>-pull-requests.json` for the others; logging out clears it). The fetch keeps the first 50 results. The Pull Requests page runs its own searches and saves nothing.

## Repositories

**Inspect repositories** lists the repositories of which an enabled team is a **code owner**, that is, named (`@org/team`) in its CODEOWNERS file (`.github/CODEOWNERS`, `CODEOWNERS` or `docs/CODEOWNERS`, in GitHub's order). To keep the number of requests low, only the repositories an enabled team has access to are checked (a team can only own code in a repository it has access to), and archived repositories are left out. Unless **Include my personal repositories** is unchecked, the repositories you own yourself are listed too, with _personal_ in place of a team, and without a CODEOWNERS check. Each repository is marked:

- **cloned**: a repository of the Local repositories path has its GitHub remote (the local folders are read again at each inspection); its local path shows;
- **missing**: not found locally, with its own **folder field** (it suggests your local repositories paths) and a **Clone** button. It runs `git clone` over SSH (`git@github.com:org/name.git`, with your own SSH keys: the token isn't used) into `<folder>/<name>`. The folder is optional: empty, the first Local repositories path is used. A repository cloned into a folder outside the local repositories paths stays "cloned" as long as that folder is a git clone. The folder must not exist yet, and the repository then shows as cloned.

The result of the last inspection is **saved locally** (`github-repositories.json`) and shown again when you open the section, brought up to date with the local repositories; click **Inspect repositories** to ask GitHub again. Logging out forgets it.

![Settings → Git: the form adding a profile, one tab per profile (provider icon and name), then the organizations and teams of a GitHub profile](../../images/settings-git.png)

![The repositories inspection: cloned and missing repositories, with their folder field and Clone button](../../images/settings-git-repositories.png)
