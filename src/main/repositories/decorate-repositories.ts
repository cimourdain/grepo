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
import type { RepositoryInventory } from '../../shared/repository'
import type { ImageLoader } from './image-loader'
import { readCurrentBranch } from './git-head'

/**
 * Decorates an inventory.
 *
 * @param inventory - what an inspection found.
 * @param rules - the naming and tag rules.
 * @param images - what reads the images of the naming rules.
 * @param branchOf - what reads a repository's current branch from its path.
 * @returns a new inventory.
 */
export function decorateInventory(
  inventory: RepositoryInventory,
  rules: RepoRules,
  images: Pick<ImageLoader, 'load'>,
  branchOf: (path: string) => string | null = readCurrentBranch
): RepositoryInventory {
  return {
    ...inventory,
    repositories: inventory.repositories.map((repository) => {
      const withImages = (parts: NamePart[]): NamePart[] =>
        parts.map((part) =>
          part.type === 'image' ? { ...part, src: images.load(part.path) } : part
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
        tags: tagsOf({ ...repository, branch }, rules.tagRules)
      }
    })
  }
}
