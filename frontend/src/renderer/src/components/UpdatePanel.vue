<!--
  The About page's updates: a button checks GitHub for a newer release (one a background check
  already found shows right away). When there is one, a button
  downloads it and restarts the app into it, showing the percentage downloaded; a build that cannot
  replace itself links to the release's page instead (as does a failed update). Outside the desktop
  app (no `window.api`), nothing shows.

  Usage:
    <UpdatePanel />
-->
<template>
  <div v-if="api" class="update-panel">
    <button type="button" class="settings-button" :disabled="checking || installing" @click="check">
      {{ checking ? 'Checking…' : 'Check for updates' }}
    </button>

    <p v-if="result?.status === 'up-to-date'" class="settings-hint" role="status">
      Grepo is up to date.
    </p>
    <p v-else-if="result?.status === 'error'" class="update-error" role="alert">
      {{ result.message }}
    </p>
    <template v-else-if="result?.status === 'available'">
      <p class="update-available" role="status">Version {{ result.latestVersion }} is available.</p>
      <button
        v-if="result.canInstall"
        type="button"
        class="settings-button update-install"
        :disabled="installing"
        @click="install"
      >
        {{ installing ? `Downloading… ${percent}%` : 'Update and restart' }}
      </button>
      <p v-else class="settings-hint">This build cannot update itself: download the new version.</p>
      <p v-if="failure" class="update-error" role="alert">{{ failure }}</p>
      <p>
        <a :href="result.releaseUrl" target="_blank" rel="noreferrer">See the release</a>
      </p>
    </template>
  </div>
</template>

<script setup lang="ts">
import { onUnmounted, ref, watch } from 'vue'

import type { UpdateCheck } from '../../../shared/app-update'
import type { IpcApi } from '../../../shared/ipc-contract'
import { useAvailableUpdate } from '../updates/use-available-update'

/** The main-process API, absent outside the desktop app. */
const api: IpcApi | undefined = (window as { api?: IpcApi }).api

const result = ref<UpdateCheck | null>(null)
const checking = ref(false)
const installing = ref(false)
const percent = ref(0)
/** Why the last update failed. */
const failure = ref('')

// What the background checks find shows without asking again.
watch(useAvailableUpdate(), (update) => {
  if (update && !checking.value && !installing.value) result.value = update
})

const stopFollowing = api?.onUpdateProgress?.((value) => {
  percent.value = value
})
onUnmounted(() => stopFollowing?.())

/** Asks for the latest release. */
async function check(): Promise<void> {
  checking.value = true
  result.value = null
  failure.value = ''
  try {
    result.value = (await api?.checkForUpdate()) ?? null
  } catch {
    result.value = { status: 'error', message: 'Could not check for updates.' }
  } finally {
    checking.value = false
  }
}

/** Downloads the release; the app restarts when it worked. */
async function install(): Promise<void> {
  installing.value = true
  percent.value = 0
  failure.value = ''
  try {
    const outcome = await api?.installUpdate()
    if (outcome && !outcome.success) {
      failure.value = outcome.message
      installing.value = false
    }
  } catch {
    failure.value = 'The update failed.'
    installing.value = false
  }
}
</script>

<style scoped src="./settings/settings-form.css"></style>
<style scoped>
.update-panel {
  margin-top: 20px;
}

.update-available {
  font-weight: 600;
}

.update-error {
  color: var(--color-danger);
}
</style>
