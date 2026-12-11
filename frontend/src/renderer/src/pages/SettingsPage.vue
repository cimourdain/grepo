<!--
  The Settings page: one section per entry of the Settings submenu of the sidebar (`AppSidebar`),
  the section shown being the one `/settings/<section>` names (General without one):
  - General: the local configuration path, the local repositories path, and the Refresh section
    inspecting the local repositories folder;
  - Git: the Github tab, the login to GitHub to use its API (and what depends on it);
  - Tools: the tools the repositories' and pull requests' buttons open them with (VS Code, custom
    ones);
  - Rules: the naming rules (the repository name displayed in the Repos page), the tags rules and
    the tag styles;
  - View: the view styling configurations of the Repos page (font size, item width) and the
    Repos presets (the sidebar's lines);
  - Theme: the color theme, included or custom;
  - Import/Export (last): export the local repositories paths, the rules and the View
    settings to a JSON file, and import such a file.
  The hidden sections stay mounted, so what they hold survives switching section (a form's input,
  a background task followed live). Every form saves by itself once valid: there is no Save button.
-->
<template>
  <section class="settings-page">
    <h2>{{ current.label }}</h2>
    <div v-show="current.key === 'general'" class="settings-section">
      <GeneralSettings :key="generation" />
    </div>
    <div v-show="current.key === 'git'" class="settings-section">
      <PageTabs :tabs="gitTabs">
        <template #github><GithubSettings /></template>
      </PageTabs>
    </div>
    <div v-show="current.key === 'tools'" class="settings-section"><ToolsSettings /></div>
    <div v-show="current.key === 'rules'" class="settings-section">
      <RulesSettings :key="generation" />
    </div>
    <div v-show="current.key === 'view'" class="settings-section">
      <ViewsSettings :key="generation" />
      <ViewSettings :key="generation" />
    </div>
    <div v-show="current.key === 'theme'" class="settings-section">
      <ThemeSettings :key="generation" />
    </div>
    <div v-show="current.key === 'import-export'" class="settings-section">
      <ImportExportSettings @imported="generation++" />
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute } from 'vue-router'

import PageTabs from '../components/PageTabs.vue'
import GeneralSettings from '../components/settings/GeneralSettings.vue'
import GithubSettings from '../components/settings/GithubSettings.vue'
import ImportExportSettings from '../components/settings/ImportExportSettings.vue'
import RulesSettings from '../components/settings/RulesSettings.vue'
import ThemeSettings from '../components/settings/ThemeSettings.vue'
import ToolsSettings from '../components/settings/ToolsSettings.vue'
import ViewsSettings from '../components/settings/ViewsSettings.vue'
import ViewSettings from '../components/settings/ViewSettings.vue'
import { settingsSectionOf, settingsSections } from '../settings/settings-sections'

/** The tabs of the Git section. */
const gitTabs = [{ key: 'github', label: 'Github' }] as const

/** Raised by an import: the sections read their settings again. */
const generation = ref(0)
const route = useRoute()

/** The section shown, named by the address. */
const current = computed(() =>
  settingsSections.find((section) => section.key === settingsSectionOf(route.params.tab))!
)
</script>

<style scoped>
.settings-page {
  padding: 20px 24px;
}

.settings-page h2 {
  margin-top: 0;
}

.settings-section {
  display: flex;
  flex-direction: column;
  gap: 20px;
}
</style>
