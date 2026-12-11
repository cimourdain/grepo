<!--
  The "Pull Request" part of the Github tab, shown once logged in. The pull requests the Repos
  page shows (their counts and links) are fetched in the background by the app:

  - Background fetch query: the GitHub search query it runs (the default one looks for the open
    pull requests awaiting your review or made by you, with passing checks and no approval);
  - Auto Refresh frequency: how many minutes between two automatic fetches; empty means none;
  - Force refresh: fetches now, and says when the last fetch was, how many pull requests it found
    or why it failed.

  The query and the frequency are saved by themselves, once valid.
-->
<template>
  <section class="settings-tab" aria-label="Pull Request">
    <h3>Pull Request</h3>
    <p class="settings-hint">
      The Repos page shows the pull requests found by a search that runs in the background. Search
      syntax is GitHub’s, with <code>AND</code>, <code>OR</code> and parentheses.
    </p>
    <label class="settings-field">
      <span>Background fetch query</span>
      <input
        v-model="query"
        type="text"
        class="pull-request-query"
        spellcheck="false"
        aria-label="Background fetch query"
      />
    </label>
    <label class="settings-field">
      <span>Auto Refresh frequency (minutes)</span>
      <input
        v-model="refreshMinutes"
        type="number"
        min="1"
        max="1440"
        step="1"
        placeholder="Empty: no automatic refresh"
        aria-label="Auto Refresh frequency"
      />
      <small class="settings-hint"
        >Empty: the pull requests are only fetched with “Force refresh”.</small
      >
    </label>
    <AutoSaveStatus :status="autoSave.status.value" :message="autoSave.message.value" />
    <div class="pull-request-refresh">
      <button type="button" class="settings-button" :disabled="refreshing" @click="forceRefresh">
        {{ refreshing ? 'Refreshing…' : 'Force refresh' }}
      </button>
      <span v-if="status?.lastRefreshedAt" class="settings-hint" role="status">
        Last fetch {{ new Date(status.lastRefreshedAt).toLocaleString() }}: {{ status.total }} pull
        request{{ status.total === 1 ? '' : 's' }}.
      </span>
      <span v-else-if="status" class="settings-hint" role="status">No fetch yet.</span>
    </div>
    <p v-if="status?.error" class="settings-message settings-message--error" role="alert">
      {{ status.error }}
    </p>
    <p v-if="loadError" class="settings-message settings-message--error" role="alert">
      {{ loadError }}
    </p>
  </section>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'

import {
  validatePullRequestSettings,
  type PullRequestRefreshStatus
} from '../../../../shared/github-pull-request-settings'
import type { IpcApi } from '../../../../shared/ipc-contract'
import { useAutoSave } from '../../settings/use-auto-save'
import AutoSaveStatus from './AutoSaveStatus.vue'

/** The main-process API, absent outside the desktop app. */
const api: IpcApi | undefined = (window as { api?: IpcApi }).api

const props = defineProps<{
  /** The git profile (its id) the panel works on. */
  profile: string
}>()

const query = ref('')
/** The frequency as typed: a number, or empty (`''`, or `null` once the field is cleared). */
const refreshMinutes = ref<number | string | null>('')
const status = ref<PullRequestRefreshStatus | null>(null)
const refreshing = ref(false)
const loadError = ref('')

/** The settings as typed, in the shape the app saves. */
function current(): { query: string; refreshMinutes: number | null } {
  const typed = refreshMinutes.value
  return {
    query: query.value,
    refreshMinutes: typed === '' || typed === null ? null : Number(typed)
  }
}

const autoSave = useAutoSave({
  source: current,
  validate: validatePullRequestSettings,
  save: async (settings) =>
    api?.savePullRequestSettings(props.profile, settings) ?? { success: true }
})

onMounted(async () => {
  if (!api) return
  try {
    const view = await api.getPullRequestSettings(props.profile)
    query.value = view.settings.query
    refreshMinutes.value = view.settings.refreshMinutes ?? ''
    status.value = view.status
  } catch {
    loadError.value = 'The pull request settings couldn’t be read.'
  }
  autoSave.markSaved()
})

/** Fetches the pull requests now (after saving what was typed). */
async function forceRefresh(): Promise<void> {
  if (!api) return
  refreshing.value = true
  loadError.value = ''
  try {
    // The fetch uses the saved query: save what is waiting first.
    await autoSave.flush()
    status.value = await api.refreshPullRequests(props.profile)
  } catch {
    loadError.value = 'The pull requests couldn’t be refreshed.'
  } finally {
    refreshing.value = false
  }
}
</script>

<style src="./settings-form.css"></style>
<style scoped>
.pull-request-query {
  font-family: ui-monospace, monospace;
}

.pull-request-refresh {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
}
</style>
