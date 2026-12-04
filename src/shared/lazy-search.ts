/**
 * The search modes of the Repos page, and the lazy one: finding the repositories referred to
 * anywhere in a free, multi-line text, such as the description of a ticket.
 *
 * @example
 * searchRepositories(repositories, 'See https://github.com/acme/api/pull/12', 'lazy').repositories
 */
import { filterRepositories, type Repository, type RepositoryFilterResult } from './repository'

/** How the search text is read: a regular expression on the names, or a text naming repositories. */
export type SearchMode = 'regex' | 'lazy'

/**
 * Normalizes a search mode read from a file or sent by the page.
 *
 * @param value - the value (untrusted).
 * @returns the mode, `regex` when unknown (presets saved before the modes).
 */
export function parseSearchMode(value: unknown): SearchMode {
  return value === 'lazy' ? 'lazy' : 'regex'
}

/** What a text refers to, all in lower case. */
interface References {
  /** Repositories referred to with their org: `org/name`. */
  keys: Set<string>
  /** Words that may be a repository's name. */
  names: Set<string>
}

/** A web or git address, with its scheme or, for GitHub and CircleCI, without. */
const LINK =
  /(?:(?:https?|ssh|git):\/\/|(?:[\w.-]+@)?(?:[\w-]+\.)*(?:github|circleci)\.com[/:])[^\s<>"'`()[\]{}|]*/gi

/** Words, possibly joined by slashes (`org/name`, a file path). */
const WORDS = /[\p{L}\p{N}_.-]+(?:\/[\p{L}\p{N}_.-]+)*/gu

/**
 * Removes what may follow a repository name: the end of a sentence, a `.git` suffix.
 *
 * @param name - the name as written.
 */
function bareName(name: string): string {
  return name.replace(/\.+$/, '').replace(/\.git$/, '')
}

/**
 * Reads a link. A GitHub or CircleCI one refers to the repository of its path only: the rest
 * (pipeline, branch, query arguments) names no other one.
 *
 * @param link - the address, in lower case.
 * @param keys - where its repository is added.
 * @returns what is left to read as words: the path of a link to another site.
 */
function readLink(link: string, keys: Set<string>): string {
  const address = link
    .replace(/^[a-z]+:\/\//, '')
    .replace(/^[^/@]*@/, '')
    .split(/[?#]/)[0]!
  const [host = '', ...segments] = address.split(/[/:]/).filter((part) => part !== '')
  // A port (`ssh://git@github.com:22/org/name`).
  if (/^\d+$/.test(segments[0] ?? '')) segments.shift()
  const add = (org?: string, name?: string): void => {
    if (org && name) keys.add(`${org}/${bareName(name)}`)
  }
  if (host.includes('circleci')) {
    const vcs = segments.findIndex((part) => part === 'github' || part === 'gh')
    if (vcs >= 0) add(segments[vcs + 1], segments[vcs + 2])
    return ' '
  }
  if (host.includes('github')) {
    // The API's addresses (`api.github.com/repos/org/name`).
    if (segments[0] === 'repos') segments.shift()
    add(segments[0], segments[1])
    return ' '
  }
  return ` ${segments.join('/')} `
}

/**
 * Collects what a text refers to.
 *
 * @param text - the text.
 * @param orgs - the orgs of the local repositories: before a slash, they say which one is meant.
 */
function referencesOf(text: string, orgs: ReadonlySet<string>): References {
  const keys = new Set<string>()
  const names = new Set<string>()
  const words = text.toLowerCase().replace(LINK, (link) => readLink(link, keys))
  for (const [run] of words.matchAll(WORDS)) {
    const parts = run.split('/')
    for (let index = 0; index < parts.length; index++) {
      const part = parts[index]!
      const next = parts[index + 1]
      if (next !== undefined && orgs.has(part)) {
        keys.add(`${part}/${bareName(next)}`)
        index++
        continue
      }
      // As written, then without punctuation around it (`_name_`, `name.`, `name.git`).
      for (const name of [part, bareName(part), part.replace(/^[._-]+|[._-]+$/g, '')]) {
        names.add(name)
      }
    }
  }
  return { keys, names }
}

/**
 * Finds the repositories a text refers to, case-insensitively: by a GitHub or CircleCI link, by
 * `org/name`, or by the name alone (the GitHub one or the folder's). An org given with a name must
 * be the repository's; a name alone matches the repositories of every org. An empty text keeps
 * them all.
 *
 * @param repositories - the repositories.
 * @param text - the text.
 */
export function findReferencedRepositories(
  repositories: readonly Repository[],
  text: string
): Repository[] {
  if (text.trim() === '') return [...repositories]
  const orgs = new Set(
    repositories.flatMap((repository) =>
      repository.github ? [repository.github.org.toLowerCase()] : []
    )
  )
  const { keys, names } = referencesOf(text, orgs)
  return repositories.filter(({ github, folderName }) => {
    if (names.has(folderName.toLowerCase())) return true
    if (!github) return false
    const name = github.name.toLowerCase()
    return names.has(name) || keys.has(`${github.org.toLowerCase()}/${name}`)
  })
}

/**
 * Searches the repositories as the mode reads the text.
 *
 * @param repositories - the repositories.
 * @param search - the text typed.
 * @param mode - the search mode.
 */
export function searchRepositories(
  repositories: readonly Repository[],
  search: string,
  mode: SearchMode
): RepositoryFilterResult {
  if (mode === 'regex') return filterRepositories(repositories, search)
  return { repositories: findReferencedRepositories(repositories, search), error: '' }
}
