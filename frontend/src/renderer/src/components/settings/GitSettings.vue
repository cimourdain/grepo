<!--
  The Git section of Settings: the git profiles, the accounts on git services (GitHub, GitLab or
  Gitea, possibly self-hosted) the app fetches repositories and pull requests from. A form adds a
  profile (a service, a name, and, for GitLab and Gitea, an optional host such as git.example.org,
  gitlab.com and gitea.com by default); below it, one tab per profile, named with its service's
  icon and its name (`GitProfileSettings`: token, organizations, pull requests, repositories).
  The profiles are shared with the sidebar and the Pull Requests pages (`profiles-client`).

  Usage:
    <GitSettings />
-->
<template>
  <div class="git-settings">
    <form class="settings-tab git-profile-form" aria-label="New git profile" @submit.prevent="add">
      <h3>Add a git profile</h3>
      <div class="git-profile-fields">
        <label class="settings-field">
          <span>Service</span>
          <select v-model="form.service" aria-label="Git service">
            <option v-for="service in gitServices" :key="service" :value="service">
              {{ gitServiceLabels[service] }}
            </option>
          </select>
        </label>
        <label class="settings-field">
          <span>Profile name</span>
          <input
            v-model="form.name"
            type="text"
            :maxlength="PROFILE_NAME_MAX_LENGTH"
            placeholder="Work"
            aria-label="Profile name"
          />
        </label>
        <label v-if="form.service !== 'github'" class="settings-field">
          <span>Host (optional)</span>
          <input
            v-model="form.host"
            type="text"
            spellcheck="false"
            :placeholder="gitServiceHosts[form.service]"
            aria-label="Host"
          />
        </label>
      </div>
      <button type="submit" class="settings-button settings-button--primary" :disabled="busy">
        Add the profile
      </button>
      <p v-if="formError" class="settings-message settings-message--error" role="alert">
        {{ formError }}
      </p>
    </form>

    <p v-if="profiles.length === 0" class="settings-hint">
      No git profile yet: add one to log in to a git service.
    </p>
    <PageTabs v-else ref="tabs" :tabs="profileTabs">
      <template v-for="profile in profiles" :key="profile.id" #[profile.id]>
        <GitProfileSettings :profile="profile" />
      </template>
    </PageTabs>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, reactive, ref } from 'vue'

import {
  gitServiceHosts,
  gitServiceLabels,
  gitServices,
  PROFILE_NAME_MAX_LENGTH,
  validateProfileForm,
  type ProfileForm
} from '../../../../shared/git-profiles'
import type { IpcApi } from '../../../../shared/ipc-contract'
import { loadProfiles, profiles } from '../../git/profiles-client'
import PageTabs from '../PageTabs.vue'
import GitProfileSettings from './GitProfileSettings.vue'

/** The main-process API, absent outside the desktop app. */
const api: IpcApi | undefined = (window as { api?: IpcApi }).api

const form = reactive<ProfileForm>({ service: 'github', name: '', host: '' })
const formError = ref('')
const busy = ref(false)
const tabs = ref<InstanceType<typeof PageTabs> | null>(null)

/** One tab per profile: its service's icon, then its name. */
const profileTabs = computed(() =>
  profiles.value.map((profile) => ({
    key: profile.id,
    label: profile.name,
    provider: profile.service
  }))
)

onMounted(loadProfiles)

/** Adds the profile of the form, and shows its tab. */
async function add(): Promise<void> {
  formError.value = validateProfileForm(
    form,
    profiles.value.map((profile) => profile.name)
  )
  if (formError.value || !api) return
  busy.value = true
  try {
    const result = await api.addGitProfile(form.service, form.name.trim(), form.host.trim())
    if (result.success) {
      form.name = ''
      form.host = ''
      await loadProfiles()
      await nextTick()
      tabs.value?.select(result.profile.id)
    } else formError.value = result.message
  } catch {
    formError.value = 'The profile couldn’t be added.'
  } finally {
    busy.value = false
  }
}
</script>

<style src="./settings-form.css"></style>
<style scoped>
.git-settings {
  display: flex;
  flex-direction: column;
  gap: 24px;
}

.git-profile-fields {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
}

.git-profile-form select,
.git-profile-form input[type='text'] {
  padding: 7px 10px;
  border: 1px solid var(--color-border);
  border-radius: 6px;
  background: var(--color-surface);
  color: var(--color-text);
}
</style>
