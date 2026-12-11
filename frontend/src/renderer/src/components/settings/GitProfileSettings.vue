<!--
  One git profile's tab of Settings → Git: logs in to its service with a personal access token,
  to use the service's API. The token is checked against the service, and saved by the app
  (encrypted with the system's keyring when there is one); it never comes back to the page, which
  only shows the account. Logging out forgets the token. Once logged in, a GitHub profile shows
  its organizations and teams, its pull requests fetch and its repositories (to clone the missing
  ones); the same for GitLab and Gitea is a future improvement. "Delete the profile" forgets the
  token and everything fetched with it.
-->
<template>
  <section class="settings-tab" :aria-label="`${profile.name} profile`">
    <h3>
      <ActionIcon action="git" :provider="profile.service" />
      {{ profile.name }}
      <span class="settings-hint"
        >{{ gitServiceLabels[profile.service] }} · {{ profile.host }}</span
      >
    </h3>
    <template v-if="state.loggedIn">
      <p class="github-account" role="status">
        Logged in as <strong>{{ state.login }}</strong><template v-if="state.name">
          ({{ state.name }})</template
        >.
      </p>
      <p v-if="!state.encrypted" class="settings-message settings-message--warning">
        No system keyring is available: the token is saved in the configuration folder, readable by
        your user only.
      </p>
      <button type="button" class="settings-button" @click="logout">Log out</button>
      <template v-if="canFetch(profile.service)">
        <GithubOrgsPanel :profile="profile.id" />
        <GithubPullRequestsPanel :profile="profile.id" />
        <GithubReposPanel :profile="profile.id" />
      </template>
      <p v-else class="settings-hint">
        The organizations, the repositories and the pull requests of
        {{ gitServiceLabels[profile.service] }} can’t be fetched yet: this is a future improvement.
      </p>
    </template>
    <form v-else class="settings-tab" @submit.prevent="login">
      <p class="settings-hint">
        Create a personal access token on {{ gitServiceLabels[profile.service] }}
        <template v-if="profile.service === 'github'">
          (<a href="https://github.com/settings/tokens" target="_blank" rel="noopener noreferrer"
            >github.com/settings/tokens</a
          >; the <code>repo</code> scope gives access to private repositories)
        </template>
        <template v-else-if="profile.service === 'gitlab'">
          (<code>{{ profile.host }}</code
          >, Preferences → Access tokens; the <code>read_api</code> scope is enough to start)
        </template>
        <template v-else>
          (<code>{{ profile.host }}</code
          >, Settings → Applications)
        </template>
        , then paste it here.
      </p>
      <label class="settings-field">
        <span>Personal access token</span>
        <input
          v-model="token"
          type="password"
          autocomplete="off"
          spellcheck="false"
          placeholder="Token"
          aria-label="Personal access token"
        />
      </label>
      <button
        type="submit"
        class="settings-button settings-button--primary"
        :disabled="token.trim() === '' || busy"
      >
        {{ busy ? 'Logging in…' : 'Log in' }}
      </button>
    </form>
    <p v-if="errorMessage" class="settings-message settings-message--error" role="alert">
      {{ errorMessage }}
    </p>
    <div class="profile-delete">
      <button
        v-if="!confirmingDelete"
        type="button"
        class="settings-button"
        @click="confirmingDelete = true"
      >
        Delete the profile
      </button>
      <template v-else>
        <span class="settings-message settings-message--warning">
          Delete “{{ profile.name }}”, its token and what was fetched with it?
        </span>
        <button type="button" class="settings-button" @click="remove">Delete</button>
        <button type="button" class="settings-button" @click="confirmingDelete = false">
          Keep
        </button>
      </template>
    </div>
  </section>
</template>

<script setup lang="ts">
import { ref } from 'vue'

import ActionIcon from '../ActionIcon.vue'
import GithubOrgsPanel from './GithubOrgsPanel.vue'
import GithubPullRequestsPanel from './GithubPullRequestsPanel.vue'
import GithubReposPanel from './GithubReposPanel.vue'

import { LOGGED_OUT, type GitLoginState } from '../../../../shared/git-auth'
import { canFetch, gitServiceLabels, type GitProfile } from '../../../../shared/git-profiles'
import type { IpcApi } from '../../../../shared/ipc-contract'
import { loadProfiles } from '../../git/profiles-client'

/** The main-process API, absent outside the desktop app. */
const api: IpcApi | undefined = (window as { api?: IpcApi }).api

const props = defineProps<{
  /** The profile this tab is for. */
  profile: GitProfile
}>()

const state = ref<GitLoginState>({ ...props.profile.login })
const token = ref('')
const busy = ref(false)
const errorMessage = ref('')
const confirmingDelete = ref(false)

/** Logs in with the token typed. */
async function login(): Promise<void> {
  if (!api) return
  busy.value = true
  errorMessage.value = ''
  try {
    const result = await api.loginToGit(props.profile.id, token.value)
    if (result.success) {
      state.value = result.state
      token.value = ''
      await loadProfiles()
    } else errorMessage.value = result.message
  } catch {
    errorMessage.value = 'The login failed.'
  } finally {
    busy.value = false
  }
}

/** Forgets the token. */
async function logout(): Promise<void> {
  if (!api) return
  errorMessage.value = ''
  try {
    await api.logoutFromGit(props.profile.id)
    state.value = { ...LOGGED_OUT }
    await loadProfiles()
  } catch {
    errorMessage.value = 'The logout failed.'
  }
}

/** Deletes the profile. */
async function remove(): Promise<void> {
  if (!api) return
  errorMessage.value = ''
  try {
    const result = await api.deleteGitProfile(props.profile.id)
    if (result.success) await loadProfiles()
    else errorMessage.value = result.message
  } catch {
    errorMessage.value = 'The profile couldn’t be deleted.'
  }
  confirmingDelete.value = false
}
</script>

<style src="./settings-form.css"></style>
<style scoped>
.settings-tab > h3 {
  display: flex;
  align-items: center;
  gap: 8px;
}

.profile-delete {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-top: 8px;
}
</style>
