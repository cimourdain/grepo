<!--
  A mock of the app painted with a theme, set on the box itself so that the theme
  isn't applied to the rest of the app: the title bar, the sidebar and the scrollbar around a mock
  page (Repos, Pull requests or Settings, chosen by its tabs). Together they read every variable of
  a theme, hover and selected states being drawn as they are. When variables change and the page
  shown reads none of them, it shows the first page that does, so that every change is seen. The
  mock data is made up and nothing in it reacts to the pointer; a click on the mock window emits
  `pick`.

  Usage:
    <ThemeAppPreview :variables="values" color-scheme="dark" />
-->
<template>
  <div class="app-preview">
    <div class="app-preview-tabs" role="tablist" aria-label="Previewed page">
      <button
        v-for="entry in pages"
        :key="entry.key"
        type="button"
        role="tab"
        :class="['settings-button', { 'settings-button--primary': page === entry.key }]"
        :aria-selected="page === entry.key"
        @click="page = entry.key"
      >
        {{ entry.label }}
      </button>
    </div>
    <!-- An inert element gets no click: its wrapper does. -->
    <div class="mock-frame" @click="emit('pick')">
      <div class="mock-window" :style="[variables, { colorScheme }]" aria-hidden="true" inert>
        <div class="mock-title-bar">
          <span>Grepo</span>
          <span class="mock-window-button">–</span>
          <span class="mock-window-button mock-window-button--hover">□</span>
          <span class="mock-window-button mock-window-button--close">×</span>
        </div>
        <div class="mock-body">
          <div class="mock-sidebar">
            <span :class="['mock-link', { 'mock-link--active': page === 'repos' }]">Repos</span>
            <span class="mock-children"
              ><span class="mock-link mock-link--hover">Backends</span></span
            >
            <span :class="['mock-link', { 'mock-link--active': page === 'pull-requests' }]">
              Pull Requests
            </span>
            <span class="mock-link"
              >Settings › <span v-if="page !== 'settings'" class="mock-tag">New</span></span
            >
            <span v-if="page === 'settings'" class="mock-children">
              <span class="mock-link">General</span>
              <span class="mock-link mock-link--active">Git</span>
              <span class="mock-link">Updates <span class="mock-tag">New</span></span>
            </span>
            <span class="mock-link">About</span>
          </div>
          <div class="mock-content">
            <component :is="current.component" />
          </div>
          <div class="mock-scrollbar"><span class="mock-thumb"></span></div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'

import { themeTokens } from '../../../../../shared/themes/theme-tokens'
import type { ThemeColorScheme } from '../../../../../shared/themes/theme-definition'
import { pageShowing, previewPages as pages, type PreviewPage } from './preview-pages'

const props = defineProps<{
  /** The theme's variables, by name. */
  variables: Record<string, string>
  /** The theme's base, which the native controls follow. */
  colorScheme: ThemeColorScheme
}>()

const emit = defineEmits<{
  pick: []
}>()

const page = ref<PreviewPage>('repos')
const current = computed(() => pages.find((entry) => entry.key === page.value)!)

watch(
  () => themeTokens.map((token) => props.variables[token]),
  (next, previous) => {
    const changed = themeTokens.filter((_, index) => next[index] !== previous[index])
    page.value = pageShowing(changed, page.value)
  }
)
</script>

<style scoped>
.app-preview {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.app-preview-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.mock-window {
  display: flex;
  flex-direction: column;
  height: 340px;
  overflow: hidden;
  border: 1px solid var(--color-border);
  border-radius: 8px;
  background: var(--color-background);
  color: var(--color-text);
  font-size: 11px;
  user-select: none;
}

.mock-title-bar {
  display: flex;
  align-items: center;
  border-bottom: 1px solid var(--color-border);
  background: var(--color-surface);
  color: var(--color-text);
}

.mock-title-bar > :first-child {
  flex: 1;
  padding: 0 8px;
  font-weight: 600;
}

.mock-window-button {
  width: 28px;
  line-height: 22px;
  text-align: center;
  color: var(--color-text-muted);
}

.mock-window-button--hover {
  background: var(--color-surface-raised);
  color: var(--color-text);
}

.mock-window-button--close {
  background: var(--color-danger-strong);
  color: var(--color-on-solid);
}

.mock-body {
  display: flex;
  flex: 1;
  min-height: 0;
}

.mock-sidebar {
  display: flex;
  flex-direction: column;
  flex-shrink: 0;
  gap: 4px;
  width: 24%;
  padding: 6px;
  border-right: 1px solid var(--color-border);
  background: var(--color-surface);
}

.mock-link {
  padding: 3px 6px;
  border-radius: 4px;
  color: var(--color-text-secondary);
}

.mock-link--hover {
  background: var(--color-surface-hover);
  color: var(--color-text);
}

.mock-link--active {
  background: var(--color-nav-active);
  color: var(--color-on-nav-active);
}

.mock-children {
  display: flex;
  flex-direction: column;
  margin-left: 8px;
  padding-left: 4px;
  border-left: 1px solid var(--color-border);
}

.mock-tag {
  padding: 0 4px;
  border: 1px solid var(--color-accent);
  border-radius: 4px;
  background: var(--color-accent-surface);
  color: var(--color-accent);
}

.mock-content {
  flex: 1;
  min-width: 0;
  padding: 8px;
  overflow: hidden;
}

.mock-scrollbar {
  width: 8px;
  background: var(--color-scrollbar-track);
}

.mock-thumb {
  display: block;
  height: 45%;
  border-radius: 4px;
  background: var(--color-scrollbar-thumb);
}
</style>
