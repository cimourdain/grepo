<!--
  The Updates tab of Settings: how many hours between two background checks for a new release
  (default 12; empty: never; saved by itself once valid, like the other forms), then the update
  panel (`UpdatePanel.vue`): the button checking for a new release, installing it, and showing the
  changelog between this version and the latest release.
-->
<template>
  <section class="settings-tab">
    <section class="settings-tab" aria-label="Automatic check">
      <h3>Automatic check</h3>
      <label class="settings-field">
        <span>Check for new releases every (hours)</span>
        <input
          v-model="updateCheckHours"
          type="number"
          :min="UPDATE_CHECK_HOURS_RANGE.min"
          :max="UPDATE_CHECK_HOURS_RANGE.max"
          step="1"
          placeholder="Empty: no automatic check"
          aria-label="Update check frequency"
        />
        <small class="settings-hint">
          Default: <code>{{ DEFAULT_UPDATE_CHECK_HOURS }}</code>. Empty: releases are only checked
          with the button below.
        </small>
      </label>
      <AutoSaveStatusLine
        :status="updatesAutoSave.status.value"
        :message="updatesAutoSave.message.value"
      />
    </section>

    <section class="settings-tab" aria-label="New release">
      <h3>New release</h3>
      <UpdatePanel />
    </section>
  </section>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'

import {
  DEFAULT_UPDATE_CHECK_HOURS,
  UPDATE_CHECK_HOURS_RANGE,
  validateUpdateCheckHours
} from '../../../../shared/app-settings'
import type { IpcApi } from '../../../../shared/ipc-contract'
import { useAutoSave } from '../../settings/use-auto-save'
import UpdatePanel from '../UpdatePanel.vue'
import AutoSaveStatusLine from './AutoSaveStatus.vue'

/** The main-process API, absent outside the desktop app. */
const api: IpcApi | undefined = (window as { api?: IpcApi }).api

/** The frequency as typed: a number, or empty. */
const updateCheckHours = ref<number | string>('')

const updatesAutoSave = useAutoSave({
  source: () => ({
    hours: updateCheckHours.value === '' ? null : Number(updateCheckHours.value)
  }),
  validate: ({ hours }) => validateUpdateCheckHours(hours),
  save: async ({ hours }) =>
    api?.saveGeneralSettings({ updateCheckHours: hours }) ?? { success: true }
})

onMounted(async () => {
  if (!api) return
  try {
    const settings = await api.getSettings()
    updateCheckHours.value = settings.updateCheckHours ?? ''
    updatesAutoSave.markSaved()
  } catch {
    // The field stays empty: the panel below still checks.
  }
})
</script>

<style scoped src="./settings-form.css"></style>
