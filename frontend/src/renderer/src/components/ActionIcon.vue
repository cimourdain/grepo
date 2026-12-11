<!--
  The icon of an action's button: Github, Circleci and VS Code have their own; a custom tool shows
  its image (an address or a local file, read by the app as the images of the rules are) or, without
  one or when it can't be read, a terminal.

  Usage:
    <ActionIcon action="github" />
    <ActionIcon action="tool:abc" icon="/home/me/zed.png" />
-->
<template>
  <img v-if="image" class="action-icon action-icon--image" :src="image" alt="" aria-hidden="true" />
  <svg
    v-else-if="action === 'github'"
    class="action-icon"
    viewBox="0 0 16 16"
    width="16"
    height="16"
    fill="currentColor"
    aria-hidden="true"
  >
    <path
      d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z"
    />
  </svg>
  <svg
    v-else-if="action === 'circleci'"
    class="action-icon"
    viewBox="0 0 24 24"
    width="16"
    height="16"
    fill="none"
    stroke="currentColor"
    stroke-width="2.4"
    aria-hidden="true"
  >
    <circle cx="12" cy="12" r="9" />
    <circle cx="12" cy="12" r="2.6" fill="currentColor" stroke="none" />
  </svg>
  <svg
    v-else-if="action === 'vscode'"
    class="action-icon"
    viewBox="0 0 24 24"
    width="16"
    height="16"
    fill="currentColor"
    fill-rule="evenodd"
    aria-hidden="true"
  >
    <path d="M16 2l6 3v14l-6 3-8.5-7.5-4 3L2 16.5v-9l1.5-1 4 3zM16 7.5v9L10.5 12z" />
  </svg>
  <svg
    v-else
    class="action-icon"
    viewBox="0 0 24 24"
    width="16"
    height="16"
    fill="none"
    stroke="currentColor"
    stroke-width="2"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <path d="M4 17l6-6-6-6M12 19h8" />
  </svg>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue'

import type { IpcApi } from '../../../shared/ipc-contract'
import { isIconUrl } from '../../../shared/tools'

const props = withDefaults(
  defineProps<{
    /** The action: `github`, `circleci`, `vscode` or `tool:<id>`. */
    action: string
    /** A custom tool's icon: an image address or a local path; empty for none. */
    icon?: string
  }>(),
  { icon: '' }
)

/** The custom icon as an image the page can show, `''` until read or when it can't be. */
const image = ref('')

watch(
  () => [props.action, props.icon] as const,
  async ([action, icon]) => {
    image.value = ''
    const api = (window as { api?: IpcApi }).api
    if (!api || !action.startsWith('tool:') || icon.trim() === '') return
    try {
      image.value = (await api.loadImage(icon.trim(), isIconUrl(icon))) ?? ''
    } catch {
      image.value = ''
    }
  },
  { immediate: true }
)
</script>

<style scoped>
.action-icon {
  display: block;
  flex-shrink: 0;
}

.action-icon--image {
  width: 16px;
  height: 16px;
  object-fit: contain;
}
</style>
