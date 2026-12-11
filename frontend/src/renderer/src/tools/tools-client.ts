/**
 * The tools of Settings → Tools, shared by the pages that show their buttons: one reactive
 * config, read from the app, which `loadTools` reads again (Settings after a change, the pages
 * when they open).
 *
 * @example
 * await loadTools()
 * enabledToolActions.value // the buttons to show
 */
import { computed, ref } from 'vue'

import type { IpcApi } from '../../../shared/ipc-contract'
import { forgetToolIcons } from './tool-icons'
import { DEFAULT_TOOLS, parseTools, toolActions, type ToolsConfig } from '../../../shared/tools'

/** The tools. */
export const tools = ref<ToolsConfig>(structuredClone(DEFAULT_TOOLS))

/** The buttons of the enabled tools. */
export const enabledToolActions = computed(() => toolActions(tools.value))

/** Reads the tools again. */
export async function loadTools(): Promise<void> {
  const api = (window as { api?: IpcApi }).api
  if (!api) return
  try {
    const read = parseTools(await api.getTools())
    // A changed icon (or a replaced file) is read again.
    if (JSON.stringify(read.custom) !== JSON.stringify(tools.value.custom)) forgetToolIcons()
    tools.value = read
  } catch {
    // The tools showing stay.
  }
}
