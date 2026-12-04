<!--
  The Theme tab of Settings: the included themes, then the custom ones, as a grid of boxes, each a
  radio button over mock pages of the app painted with the theme's own colors (`ThemeAppPreview`).
  Choosing one, by its radio button or a click on its mock window, applies it at once and saves it;
  the page buttons only change what is previewed. A custom theme can be deleted (asking for confirmation inline).
  "Create a theme" opens the form (`CustomThemeForm`), filled with the selected theme's values; the
  theme created is selected.
-->
<template>
  <fieldset class="theme-settings">
    <legend>Theme</legend>
    <div class="theme-list" role="radiogroup" aria-label="Theme">
      <div
        v-for="theme in choices"
        :key="theme.key"
        class="theme-entry"
        :class="{ 'theme-entry--selected': selected === theme.key }"
      >
        <label class="theme-choice" :title="theme.description">
          <input
            type="radio"
            name="theme"
            :value="theme.key"
            :checked="selected === theme.key"
            @change="select(theme.key)"
          />
          <span class="theme-name">{{ theme.definition.name }}</span>
        </label>
        <ThemeAppPreview
          class="theme-entry-preview"
          :variables="theme.definition.values"
          :color-scheme="theme.definition.colorScheme"
          @pick="select(theme.key)"
        />
        <div v-if="theme.custom" class="theme-delete">
          <template v-if="toDelete === theme.key">
            <span>Delete?</span>
            <button type="button" class="settings-button" @click="remove(theme.definition.name)">
              Delete
            </button>
            <button type="button" class="settings-button" @click="toDelete = null">Cancel</button>
          </template>
          <button
            v-else
            type="button"
            class="settings-button"
            :aria-label="`Delete ${theme.definition.name}`"
            @click="toDelete = theme.key"
          >
            Delete
          </button>
        </div>
      </div>
    </div>
    <p v-if="failure" class="theme-failure" role="alert">{{ failure }}</p>
    <CustomThemeForm
      v-if="base"
      :base="base"
      :taken-names="takenNames"
      @created="onCreated"
      @cancel="base = null"
    />
    <button v-else type="button" class="settings-button theme-create" @click="openForm">
      Create a theme
    </button>
  </fieldset>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, shallowRef } from 'vue'

import {
  customThemeSelection,
  DEFAULT_COLOR_THEME,
  type ThemeSelection
} from '../../../../shared/app-settings'
import type { IpcApi } from '../../../../shared/ipc-contract'
import { includedThemeNames } from '../../../../shared/themes/custom-theme'
import { includedThemeChoices, includedThemes } from '../../../../shared/themes/included-themes'
import type { ThemeDefinition } from '../../../../shared/themes/theme-definition'
import { applyTheme } from '../../themes/apply-theme'
import CustomThemeForm from './CustomThemeForm.vue'
import ThemeAppPreview from './preview/ThemeAppPreview.vue'

/** The main-process API, absent outside the desktop app. */
const api: IpcApi | undefined = (window as { api?: IpcApi }).api

const selected = ref<ThemeSelection>(DEFAULT_COLOR_THEME)
const customThemes = ref<ThemeDefinition[]>([])
const failure = ref('')
/** The theme the open form started from; `null`: the form is closed. */
const base = shallowRef<ThemeDefinition | null>(null)
/** The custom theme whose deletion waits for a confirmation. */
const toDelete = ref<ThemeSelection | null>(null)

const choices = computed(() => [
  ...includedThemeChoices.map((choice) => ({
    key: choice.key as ThemeSelection,
    description: choice.description,
    definition: includedThemes[choice.key],
    custom: false
  })),
  ...customThemes.value.map((theme) => ({
    key: customThemeSelection(theme.name),
    description: 'Your theme.',
    definition: theme,
    custom: true
  }))
])

const takenNames = computed(() => [
  ...includedThemeNames,
  ...customThemes.value.map((theme) => theme.name)
])

/** Reads the custom themes. */
async function loadThemes(): Promise<void> {
  customThemes.value = (await api?.listCustomThemes()) ?? []
}

onMounted(async () => {
  if (!api) return
  try {
    await loadThemes()
    selected.value = (await api.getSettings()).colorTheme
  } catch {
    failure.value = 'The themes couldn’t be read.'
  }
})

/** Opens the form, filled with the selected theme. */
function openForm(): void {
  const current = choices.value.find((choice) => choice.key === selected.value)
  base.value = current?.definition ?? includedThemes[DEFAULT_COLOR_THEME]
}

/**
 * Applies a theme and saves it.
 *
 * @param theme - the chosen theme.
 */
async function select(theme: ThemeSelection): Promise<void> {
  selected.value = theme
  applyTheme(theme, customThemes.value)
  failure.value = ''
  try {
    const result = await api?.setColorTheme(theme)
    if (result && !result.success) failure.value = 'The theme couldn’t be saved.'
  } catch {
    failure.value = 'The theme couldn’t be saved.'
  }
}

/**
 * Closes the form and selects the new theme.
 *
 * @param name - the theme created.
 */
async function onCreated(name: string): Promise<void> {
  base.value = null
  try {
    await loadThemes()
    await select(customThemeSelection(name))
  } catch {
    failure.value = 'The themes couldn’t be read.'
  }
}

/**
 * Deletes a custom theme; the default one takes its place if it was selected.
 *
 * @param name - the theme.
 */
async function remove(name: string): Promise<void> {
  toDelete.value = null
  failure.value = ''
  try {
    const result = await api?.deleteCustomTheme(name)
    if (result && !result.success) failure.value = result.message
    else if (selected.value === customThemeSelection(name)) await select(DEFAULT_COLOR_THEME)
    await loadThemes()
  } catch {
    failure.value = 'The theme couldn’t be deleted.'
  }
}
</script>

<style src="./settings-form.css"></style>
<style scoped>
.theme-settings {
  border: none;
  margin: 0;
  padding: 0;
}

.theme-settings legend {
  padding: 0;
  margin-bottom: 12px;
  font-size: 1.1em;
  font-weight: 600;
}

.theme-list {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 380px), 1fr));
  gap: 12px;
}

.theme-entry {
  padding: 8px;
  border: 1px solid var(--color-border);
  border-radius: 8px;
  background: var(--color-surface);
}

.theme-entry--selected {
  border-color: var(--color-accent);
  background: var(--color-accent-surface);
}

.theme-choice {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 8px;
  cursor: pointer;
}

.theme-name {
  font-weight: 600;
}

.theme-entry-preview :deep(.mock-frame) {
  cursor: pointer;
}

.theme-delete {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: 6px;
  font-size: 0.85em;
}

.theme-create {
  margin-top: 16px;
}

.custom-theme-form {
  margin-top: 20px;
}

.theme-failure {
  color: var(--color-danger);
}
</style>
