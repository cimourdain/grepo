/**
 * The git profiles of Settings → Git: accounts on a git service, each with its own token,
 * organizations, repositories and pull requests.
 *
 * @example
 * validateProfileForm({ service: 'gitlab', name: 'Work', host: 'git.example.org' }) // ''
 */
import type { GitLoginState } from './git-auth'

/** The git services a profile can be an account on. */
export const gitServices = ['github', 'gitlab', 'gitea'] as const

/** One of those services. */
export type GitService = (typeof gitServices)[number]

/** What each service is called. */
export const gitServiceLabels: Readonly<Record<GitService, string>> = {
  github: 'GitHub',
  gitlab: 'GitLab',
  gitea: 'Gitea'
}

/** The host a profile uses when it gives none. */
export const gitServiceHosts: Readonly<Record<GitService, string>> = {
  github: 'github.com',
  gitlab: 'gitlab.com',
  gitea: 'gitea.com'
}

/** The longest name of a profile. */
export const PROFILE_NAME_MAX_LENGTH = 40

/** An account on a git service. */
export interface GitProfile {
  /** Its unique identifier. */
  id: string
  service: GitService
  /** Its name, chosen by the user: the tab and the menu entry show it. */
  name: string
  host: string
  login: GitLoginState
}

/** The answer to adding a profile. */
export type AddGitProfileResult =
  { success: true; profile: GitProfile } | { success: false; message: string }

/** The values of the form adding a profile. */
export interface ProfileForm {
  service: GitService
  name: string
  /** Empty for the service's own host. */
  host: string
}

/**
 * Checks the form adding a profile, as the app does.
 *
 * @param form - its values.
 * @param names - the names the other profiles have.
 * @returns what is wrong, empty when it can be added.
 */
export function validateProfileForm(form: ProfileForm, names: readonly string[] = []): string {
  const name = form.name.trim()
  if (name === '') return 'Give the profile a name.'
  if (names.some((other) => other.toLowerCase() === name.toLowerCase())) {
    return `A profile is already named “${name}”.`
  }
  return ''
}

/**
 * Tells whether the app can fetch a profile's organizations, repositories and pull requests:
 * only GitHub's for now.
 *
 * @param service - the profile's service.
 */
export function canFetch(service: GitService): boolean {
  return service === 'github'
}
