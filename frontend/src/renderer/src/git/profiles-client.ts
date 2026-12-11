/**
 * The git profiles of Settings → Git, shared by the sidebar, the pages and Settings: one reactive
 * list read from the app, with each profile's login state, which `loadProfiles` reads again.
 *
 * @example
 * await loadProfiles()
 * loggedInProfiles.value // the profiles the pull requests can be fetched with
 */
import { computed, ref } from 'vue'

import type { GitProfile } from '../../../shared/git-profiles'
import type { IpcApi } from '../../../shared/ipc-contract'

/** Every profile, in the order they were added. */
export const profiles = ref<GitProfile[]>([])

/** The profiles that are logged in. */
export const loggedInProfiles = computed(() =>
  profiles.value.filter((profile) => profile.login.loggedIn)
)

/** Reads the profiles again. */
export async function loadProfiles(): Promise<void> {
  const api = (window as { api?: IpcApi }).api
  if (!api) return
  try {
    profiles.value = await api.listGitProfiles()
  } catch {
    // The list showing stays.
  }
}
