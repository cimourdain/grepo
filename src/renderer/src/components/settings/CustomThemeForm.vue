<!--
  The form creating a custom theme, filled with the values of the theme it starts from. In the
  basic mode, each variable has a color picker; in the advanced mode, the variables are written as
  CSS, with their documentation (`ThemeVariablesHelp`). A preview (`ThemeAppPreview`, mock pages of
  the app, as in the themes list) follows every change, beside the fields and in sight while
  scrolling; while the CSS isn't valid, it keeps the last valid one and says what is wrong. Emits
  `created` with the new theme's name, or `cancel`.

  Usage:
    <CustomThemeForm :base="theme" :taken-names="names" @created="select" @cancel="close" />
-->
<template>
  <form class="settings-tab custom-theme-form" aria-label="New theme" @submit.prevent="create">
    <h3>New theme</h3>
    <label class="settings-field">
      <span>Name</span>
      <input v-model="name" type="text" :maxlength="THEME_NAME_MAX_LENGTH" />
    </label>
    <div class="theme-mode" role="radiogroup" aria-label="Mode">
      <label v-for="option in modes" :key="option.key">
        <input
          type="radio"
          name="theme-mode"
          :value="option.key"
          :checked="mode === option.key"
          :disabled="option.key === 'basic' && sourceProblem !== ''"
          @change="setMode(option.key)"
        />
        {{ option.label }}
      </label>
    </div>

    <div class="theme-editor">
      <div class="theme-fields">
        <template v-if="mode === 'basic'">
          <div class="theme-scheme">
            <label>
              Color scheme
              <select v-model="colorScheme" aria-describedby="theme-scheme-hint">
                <option value="light">Light</option>
                <option value="dark">Dark</option>
              </select>
            </label>
            <p id="theme-scheme-hint" class="settings-hint">
              Says whether this is a light or a dark theme. It changes none of the colors below: it
              sets how the controls drawn by the system look, such as checkboxes, radio buttons and
              drop-down lists. Choose the one matching your background, so that they don’t stand
              out. The Settings page preview shows it on a checkbox and a drop-down list.
            </p>
          </div>
          <fieldset v-for="group in themeTokenGroups" :key="group.label" class="theme-group">
            <legend>{{ group.label }}</legend>
            <label
              v-for="(description, token) in group.tokens"
              :key="token"
              class="theme-variable"
              :title="description"
            >
              <input
                type="color"
                :value="pickerColor(values[token]!)"
                :aria-label="token"
                @input="pick(token, ($event.target as HTMLInputElement).value)"
              />
              <code>{{ token }}</code>
            </label>
          </fieldset>
        </template>

        <template v-else>
          <label class="settings-field">
            <span>CSS variables</span>
            <textarea v-model="source" class="theme-source" rows="18" spellcheck="false"></textarea>
          </label>
          <p v-if="sourceProblem" class="settings-message settings-message--error" role="alert">
            {{ sourceProblem }}
          </p>
          <ThemeVariablesHelp />
        </template>
      </div>
      <ThemeAppPreview
        class="custom-theme-preview"
        :variables="{ ...values }"
        :color-scheme="colorScheme"
      />
    </div>

    <p v-if="errorMessage" class="settings-message settings-message--error" role="alert">
      {{ errorMessage }}
    </p>
    <div class="theme-actions">
      <button
        type="submit"
        class="settings-button settings-button--primary"
        :disabled="busy || sourceProblem !== ''"
      >
        Create theme
      </button>
      <button type="button" class="settings-button" @click="emit('cancel')">Cancel</button>
    </div>
  </form>
</template>

<script setup lang="ts">
import { reactive, ref, watch } from 'vue'

import type { IpcApi } from '../../../../shared/ipc-contract'
import {
  parseThemeSource,
  pickerColor,
  THEME_NAME_MAX_LENGTH,
  validateThemeName,
  withPickedColor
} from '../../../../shared/themes/custom-theme'
import { themeSourceOf } from '../../../../shared/themes/theme-css'
import type { ThemeColorScheme, ThemeDefinition } from '../../../../shared/themes/theme-definition'
import { themeTokenGroups } from '../../../../shared/themes/theme-tokens'
import ThemeAppPreview from './preview/ThemeAppPreview.vue'
import ThemeVariablesHelp from './ThemeVariablesHelp.vue'

const props = defineProps<{
  /** The theme whose values fill the form (read when it opens). */
  base: ThemeDefinition
  /** The names the new theme can't take. */
  takenNames: readonly string[]
}>()

const emit = defineEmits<{
  created: [name: string]
  cancel: []
}>()

const modes = [
  { key: 'basic', label: 'Basic' },
  { key: 'advanced', label: 'Advanced' }
] as const

const name = ref('')
const mode = ref<(typeof modes)[number]['key']>('basic')
const colorScheme = ref<ThemeColorScheme>(props.base.colorScheme)
const values = reactive<Record<string, string>>({ ...props.base.values })
const source = ref('')
const sourceProblem = ref('')
const errorMessage = ref('')
const busy = ref(false)

/**
 * Gives a variable the picked color.
 *
 * @param token - the variable.
 * @param picked - the picker's `#rrggbb`.
 */
function pick(token: string, picked: string): void {
  values[token] = withPickedColor(values[token]!, picked)
}

/** Takes what the CSS sets, when it is valid. */
function readSource(): void {
  const parsed = parseThemeSource(source.value, props.base)
  sourceProblem.value = parsed.success ? '' : parsed.message
  if (!parsed.success) return
  colorScheme.value = parsed.colorScheme
  Object.assign(values, parsed.values)
}

// `sync`: what is created is what is typed, even right after the last key.
watch(source, readSource, { flush: 'sync' })

/**
 * Changes mode. While the CSS isn't valid, the basic mode can't be chosen (its radio is disabled),
 * so that nothing typed is lost.
 *
 * @param next - the mode.
 */
function setMode(next: (typeof modes)[number]['key']): void {
  if (next === 'advanced') {
    source.value = themeSourceOf({ name: '', colorScheme: colorScheme.value, values })
  }
  mode.value = next
}

/** Saves the theme. */
async function create(): Promise<void> {
  const trimmed = name.value.trim()
  errorMessage.value = validateThemeName(trimmed, props.takenNames)
  if (errorMessage.value !== '' || sourceProblem.value !== '') return
  busy.value = true
  try {
    const api = (window as { api?: IpcApi }).api
    if (!api) throw new Error('unavailable')
    // A plain copy: a reactive proxy can't cross the IPC boundary.
    const result = await api.createCustomTheme({
      name: trimmed,
      colorScheme: colorScheme.value,
      values: { ...values }
    })
    if (result.success) emit('created', trimmed)
    else errorMessage.value = result.message
  } catch {
    errorMessage.value = 'The theme couldn’t be saved.'
  } finally {
    busy.value = false
  }
}
</script>

<style src="./settings-form.css"></style>
<style scoped>
.theme-mode,
.theme-actions {
  display: flex;
  gap: 12px;
}

.theme-editor {
  display: flex;
  gap: 16px;
}

.theme-fields {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 16px;
  min-width: 0;
}

/* Beside the fields, and in sight while the variables further down are edited. */
.custom-theme-preview {
  position: sticky;
  top: 8px;
  z-index: 1;
  display: flex;
  flex-direction: column;
  flex-shrink: 0;
  gap: 8px;
  align-self: flex-start;
  width: 45%;
  max-width: 520px;
}

.theme-scheme select,
.theme-source {
  border: 1px solid var(--color-border);
  border-radius: 6px;
  background: var(--color-surface);
  color: var(--color-text);
}

.theme-scheme {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.theme-scheme select {
  margin-left: 8px;
  padding: 4px 8px;
}

.theme-source {
  padding: 8px 10px;
  font-family: ui-monospace, monospace;
  resize: vertical;
}

.theme-group {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
  gap: 6px 12px;
  margin: 0;
  padding: 8px 12px;
  border: 1px solid var(--color-border);
  border-radius: 8px;
}

.theme-variable {
  display: flex;
  align-items: center;
  gap: 8px;
}

.theme-variable input {
  width: 36px;
  height: 24px;
  padding: 0;
  border: none;
  background: none;
  cursor: pointer;
}
</style>
