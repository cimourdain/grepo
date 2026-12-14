# Pull Requests

While at least one git profile is logged in (Settings → Git), the sidebar shows a **Git** entry (git icon) with:

- **Pull Requests**: the pull requests fetched from **all** the logged-in profiles, merged; each line names its profile. This page has **no search query**, only filters (text, status, profile) and a sort (last fetched order, title, repository, author, status).
- one page **per logged-in profile**, named with its service's icon and the profile name, showing that profile's pull requests with the same filters and sort.

On the page of a **GitHub** profile, a search query is available: it searches GitHub with a query you can edit (the same syntax as the website's search, `AND`, `OR` and parentheses included), starting with:

```text
is:pr (review-requested:@me OR author:@me) state:open archived:false sort:updated-desc -draft:true status:success -review:approved
```

![The Git → Pull Requests page: the pull requests of every profile, with filters, sort, and each one's profile, author, status, repository, tags and tool buttons](../images/pull-requests.png)

![The page of a GitHub profile: the search query above the filters](../images/pull-requests-github.png)

These pages **open on the saved result of the background fetch** (see [Pull Request settings](./settings/git.md#pull-request)), with its query in the field; nothing is asked to GitHub until you click **Search**, which runs the query typed and shows its result without saving it.

**Search** runs the query typed, **Default query** goes back to the one above. The first 50 results are listed, each with:

- the pull request's **title**, a link to it, with a _draft_ mark when it is one;
- its **status**, the state of the last commit's checks (Success, Failure, Pending, Error, or No checks);
- its **number** (`#123`), right after the title, then its **author**;
- its **repository**, a link to the repository's home page, named by the naming rules of Settings → Renaming rules (as on the Repos page), followed by the tags the tag rules give it (for a repository that isn't in the local library the rules see its name and org, but no path or branch);
- when the repository is in the local repositories library, a **Circleci** icon button (if it has a `.circleci/` folder) and one button per enabled [tool](./settings/tools.md) (VS Code, the custom ones), which do what the Repos page's buttons do.

A search of this page is not saved: the pull requests the Repos page uses come from the background fetch of the Github settings. A failed search shows GitHub's reason (for example a token without the `repo` scope). The query isn't saved: the page starts on the default one each time.

A search query for GitLab and Gitea profiles, and fetching their pull requests (merge requests), are future improvements: their pages say so.
