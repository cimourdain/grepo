/**
 * Gives the repositories of an inventory their clean names and tags, from the rules of
 * Settings → Repos, and their current branch, read from the repository itself. It runs each time the repositories are read, not when they are inspected, so a
 * change of rules shows at once without inspecting the disk again.
 *
 * @example
 * const decorated = decorateInventory(inventory, rules, imageLoader)
 */
import {
  applyNamingRules,
  cleanTextOf,
  tagsOf,
  type NamePart,
  type RepoRules
} from '../../shared/repo-rules'
import {
  pullRequestsOf,
  type FoundPullRequest,
  type ListedPullRequest
} from '../../shared/github-pull-requests'
import type { Repository, RepositoryInventory } from '../../shared/repository'
import type { ImageLoader } from './image-loader'
import { readCurrentBranch } from './git-head'

/**
 * Decorates an inventory.
 *
 * @param inventory - what an inspection found.
 * @param rules - the naming and tag rules.
 * @param images - what reads the images of the naming rules.
 * @param branchOf - what reads a repository's current branch from its path.
 * @param pullRequests - what the last pull requests search found: each repository gets its own.
 * @returns a new inventory.
 */
export function decorateInventory(
  inventory: RepositoryInventory,
  rules: RepoRules,
  images: Pick<ImageLoader, 'load'>,
  branchOf: (path: string) => string | null = readCurrentBranch,
  pullRequests: readonly FoundPullRequest[] = []
): RepositoryInventory {
  return {
    ...inventory,
    repositories: inventory.repositories.map((repository) => {
      const withImages = (parts: NamePart[]): NamePart[] =>
        parts.map((part) =>
          part.type === 'image' ? { ...part, src: images.load(part.path, part.remote) } : part
        )
      const cleanParts = withImages(applyNamingRules(repository.folderName, rules.namingRules))
      const branch = branchOf(repository.path)
      const branchParts =
        branch === null
          ? []
          : withImages(applyNamingRules(branch, rules.branchRules, { words: false }))
      return {
        ...repository,
        cleanParts,
        cleanName: cleanTextOf(cleanParts),
        branch,
        branchParts,
        pullRequests: repository.github
          ? pullRequestsOf(pullRequests, repository.github.org, repository.github.name)
          : [],
        tags: tagsOf({ ...repository, branch }, rules.tagRules)
      }
    })
  }
}

/**
 * Gives the pull requests of a search their repository's displayed name (the naming rules) and
 * tags (the tag rules). A repository that is in the local library is matched by its GitHub remote,
 * so its folder name, path and branch feed the rules; the others are tested on what GitHub gives
 * (the name and org; no path, no branch).
 *
 * @param found - the pull requests.
 * @param local - the local repositories, as `decorateInventory` returns them.
 * @param rules - the naming and tag rules.
 * @param images - what reads the images of the naming rules.
 */
export function decoratePullRequests(
  found: readonly FoundPullRequest[],
  local: readonly Repository[],
  rules: RepoRules,
  images: Pick<ImageLoader, 'load'>
): ListedPullRequest[] {
  return found.map((pullRequest) => {
    const repository = local.find(
      (candidate) =>
        candidate.github?.org.toLowerCase() === pullRequest.org.toLowerCase() &&
        candidate.github.name.toLowerCase() === pullRequest.name.toLowerCase()
    )
    const folderName = repository?.folderName ?? pullRequest.name
    return {
      ...pullRequest,
      nameParts: applyNamingRules(folderName, rules.namingRules).map((part) =>
        part.type === 'image' ? { ...part, src: images.load(part.path, part.remote) } : part
      ),
      tags: tagsOf(
        {
          folderName,
          realName: `${pullRequest.org}/${pullRequest.name}`,
          path: repository?.path ?? '',
          github: { host: 'github.com', org: pullRequest.org, name: pullRequest.name },
          branch: repository?.branch ?? null
        },
        rules.tagRules
      )
    }
  })
}
