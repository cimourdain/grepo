<!--
  The Tools page of Settings: the tools the buttons of the Repos and Pull Requests pages open a
  repository with. Two sections:
  - Supported tools: VS Code, enabled by default (a disabled tool has no button), and how it opens
    repositories ("Open in a VS Code workspace:"): "Never" (one window per repository), "Only Multiple" (a plain window for
    one repository, one workspace window for several: the default) or "Always" (always a workspace,
    even for one repository);
  - Custom: a form adding a tool, its fields and its button on one line (a name, an optional icon, an `https:` image address or a local file, and
    a command with the placeholders {path}, {name} and {org}), and the list of the tools, each
    editable and deletable.
  Everything saves by itself once valid, and the pages' buttons follow.
-->
<template>
  <div class="tools-settings">
    <section class="settings-tab" aria-label="Supported tools">
      <h3>Supported tools</h3>
      <div class="tool-card">
        <div class="tool-heading">
          <ActionIcon action="vscode" />
          <strong>VS Code</strong>
        </div>
        <label class="tool-check">
          <input v-model="vscode.enabled" type="checkbox" />
          Enabled
          <span class="settings-hint"
            >When enabled, its button is on every repository and pull request.</span
          >
        </label>
        <div class="settings-field">
          <label class="tool-mode">
            <span>Open in a VS Code workspace:</span>
            <select v-model="vscode.workspaceMode" :disabled="!vscode.enabled">
              <option v-for="mode in workspaceModes" :key="mode" :value="mode">
                {{ workspaceModeLabels[mode] }}
              </option>
            </select>
          </label>
          <span class="settings-hint">{{ workspaceModeHints[vscode.workspaceMode] }}</span>
        </div>
      </div>
    </section>

    <section class="settings-tab" aria-label="Custom tools">
      <h3>Custom</h3>
      <p class="settings-hint">
        A custom tool runs a command, through the shell, in the folder of the repository (once per
        repository when several are selected). The command can use
        <template v-for="(placeholder, index) in toolPlaceholders" :key="placeholder.token"
          ><code>{{ placeholder.token }}</code> ({{ placeholder.meaning }}){{
            index < toolPlaceholders.length - 1 ? ', ' : '.'
          }}</template
        >
        Each is replaced by its value, already quoted: don’t add quotes around it.
      </p>
      <form class="tool-form" aria-label="Custom tool" @submit.prevent="submitDraft">
        <label class="settings-field">
          <span>Name</span>
          <input
            v-model="draft.name"
            type="text"
            :maxlength="TOOL_NAME_MAX_LENGTH"
            placeholder="Zed"
            aria-label="Tool name"
          />
        </label>
        <label class="settings-field">
          <span>Icon (optional)</span>
          <span class="tool-icon-input">
            <input
              v-model="draft.icon"
              type="text"
              placeholder="https://… or /path/to/icon.png"
              aria-label="Tool icon"
            />
            <button type="button" class="settings-button" @click="pickIcon">Choose…</button>
          </span>
        </label>
        <label class="settings-field">
          <span>Command</span>
          <input
            v-model="draft.command"
            type="text"
            spellcheck="false"
            placeholder="zed {path}"
            aria-label="Tool command"
          />
        </label>
        <div class="tool-form-actions">
          <button type="submit" class="settings-button settings-button--primary">
            {{ editingId === null ? 'Add the tool' : 'Update the tool' }}
          </button>
          <button
            v-if="editingId !== null"
            type="button"
            class="settings-button"
            @click="cancelEdit"
          >
            Cancel
          </button>
        </div>
        <p v-if="formError" class="settings-message settings-message--error" role="alert">
          {{ formError }}
        </p>
      </form>

      <p v-if="custom.length === 0" class="settings-hint">No custom tool yet.</p>
      <ul v-else class="tool-list" aria-label="Custom tools list">
        <li v-for="tool in custom" :key="tool.id" class="tool-card tool-item">
          <div class="tool-heading">
            <ActionIcon :action="`tool:${tool.id}`" :icon="tool.icon" />
            <strong>{{ tool.name }}</strong>
          </div>
          <code class="tool-command">{{ tool.command }}</code>
          <div class="tool-item-actions">
            <button
              type="button"
              class="settings-button"
              :aria-label="`Edit ${tool.name}`"
              @click="edit(tool)"
            >
              Edit
            </button>
            <button
              type="button"
              class="settings-button"
              :aria-label="`Delete ${tool.name}`"
              @click="remove(tool)"
            >
              Delete
            </button>
          </div>
        </li>
      </ul>
    </section>

    <AutoSaveStatus :status="autoSave.status.value" :message="autoSave.message.value" />
    <p v-if="loadError" class="settings-message settings-message--error" role="alert">
      {{ loadError }}
    </p>
  </div>
</template>

<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'

import type { IpcApi } from '../../../../shared/ipc-contract'
import {
  DEFAULT_TOOLS,
  parseTools,
  TOOL_NAME_MAX_LENGTH,
  toolPlaceholders,
  validateCustomTool,
  validateTools,
  workspaceModeHints,
  workspaceModeLabels,
  workspaceModes,
  type CustomTool,
  type ToolsConfig
} from '../../../../shared/tools'
import { useAutoSave } from '../../settings/use-auto-save'
import { forgetToolIcons } from '../../tools/tool-icons'
import { loadTools } from '../../tools/tools-client'
import ActionIcon from '../ActionIcon.vue'
import AutoSaveStatus from './AutoSaveStatus.vue'

/** The main-process API, absent outside the desktop app. */
const api: IpcApi | undefined = (window as { api?: IpcApi }).api

const vscode = reactive({ ...DEFAULT_TOOLS.vscode })
const custom = ref<CustomTool[]>([])
const loadError = ref('')

/** The form's tool: a new one, or the one being edited (`editingId`). */
const draft = reactive<CustomTool>({ id: '', name: '', icon: '', command: '' })
const editingId = ref<string | null>(null)
const formError = ref('')

/** The tools as the page edits them, in the shape the app saves. */
function currentTools(): ToolsConfig {
  return { vscode: { ...vscode }, custom: custom.value.map((tool) => ({ ...tool })) }
}

const autoSave = useAutoSave({
  source: currentTools,
  validate: validateTools,
  save: async (tools) => {
    const result = (await api?.saveTools(tools)) ?? { success: true as const }
    // The pages' buttons follow what was saved.
    if (result.success) await loadTools()
    return result
  }
})

onMounted(async () => {
  // A file may have been replaced since the icons were read.
  forgetToolIcons()
  if (!api) return
  try {
    const tools = parseTools(await api.getTools())
    Object.assign(vscode, tools.vscode)
    custom.value = tools.custom
  } catch {
    loadError.value = 'The tools couldn’t be read.'
  }
  autoSave.markSaved()
})

/** Empties the form. */
function resetDraft(): void {
  Object.assign(draft, { id: '', name: '', icon: '', command: '' })
  editingId.value = null
  formError.value = ''
}

/** Adds the form's tool, or updates the one being edited, when it is valid. */
function submitDraft(): void {
  const others = custom.value
    .filter((tool) => tool.id !== editingId.value)
    .map((tool) => tool.name.trim().toLowerCase())
  const problem = validateCustomTool(draft, others)
  if (problem) {
    formError.value = problem
    return
  }
  const tool: CustomTool = {
    id: editingId.value ?? crypto.randomUUID(),
    name: draft.name.trim(),
    icon: draft.icon.trim(),
    command: draft.command.trim()
  }
  if (editingId.value === null) custom.value.push(tool)
  else custom.value = custom.value.map((item) => (item.id === tool.id ? tool : item))
  resetDraft()
}

/**
 * Fills the form with a tool to edit.
 *
 * @param tool - the tool.
 */
function edit(tool: CustomTool): void {
  Object.assign(draft, tool)
  editingId.value = tool.id
  formError.value = ''
}

/** Gives up editing. */
function cancelEdit(): void {
  resetDraft()
}

/**
 * Deletes a tool.
 *
 * @param tool - the tool.
 */
function remove(tool: CustomTool): void {
  custom.value = custom.value.filter((item) => item.id !== tool.id)
  if (editingId.value === tool.id) resetDraft()
}

/** Chooses the icon's image file. */
async function pickIcon(): Promise<void> {
  const path = await api?.pickImage()
  if (path) draft.icon = path
}
</script>

<style src="./settings-form.css"></style>
<style scoped>
.tools-settings {
  display: flex;
  flex-direction: column;
  gap: 24px;
}

.tool-card {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px 14px;
  border: 1px solid var(--color-border);
  border-radius: 8px;
  background: var(--color-surface);
}

.tool-heading {
  display: flex;
  align-items: center;
  gap: 8px;
}

.tool-check {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

.settings-field select,
.tool-icon-input input {
  padding: 7px 10px;
  border: 1px solid var(--color-border);
  border-radius: 6px;
  background: var(--color-surface);
  color: var(--color-text);
}

.tool-mode {
  display: flex;
  align-items: center;
  gap: 8px;
  font-weight: 600;
}

.tool-mode select {
  font-weight: normal;
}

.tool-form {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: 12px;
  padding: 12px 14px;
  border: 1px solid var(--color-border);
  border-radius: 8px;
}

.tool-form .settings-field {
  flex: 1 1 160px;
  min-width: 0;
}

.tool-form .settings-field:nth-of-type(2) {
  flex-grow: 2;
}

.tool-form > .settings-message {
  flex-basis: 100%;
  margin: 0;
}

.tool-icon-input {
  display: flex;
  gap: 8px;
}

.tool-icon-input input {
  flex: 1;
}

.tool-form-actions,
.tool-item-actions {
  display: flex;
  gap: 8px;
}

.tool-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.tool-item {
  flex-direction: row;
  flex-wrap: wrap;
  align-items: center;
}

.tool-command {
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
  color: var(--color-text-secondary);
}
</style>
