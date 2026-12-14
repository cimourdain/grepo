<!--
  The Settings page: one section per entry of the Settings submenu of the sidebar (`AppSidebar`),
  the section shown being the one `/settings/<section>` names (General without one):
  - General: the local configuration path, the local repositories path, and the Refresh section
    inspecting the local repositories folder;
  - Git: the git profiles (GitHub, GitLab, Gitea accounts), a tab each;
  - Tools: the tools the repositories' and pull requests' buttons open them with (VS Code, custom
    ones);
  - Renaming rules: the naming rules (the repository name displayed in the Repos page) and the
    branch rules;
  - Tags: the tags rules and the tag styles (one component, `RulesSettings`, holds both tabs'
    rules: they are saved together);
  - View: the view styling configurations of the Repos page (font size, item width) and the
    Repos presets (the sidebar's lines);
  - Theme: the color theme, included or custom;
  - Updates: the frequency of the background checks for a new release, the check, the changelog
    and the update itself;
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
      <GitSettings />
    </div>
    <div v-show="current.key === 'tools'" class="settings-section"><ToolsSettings /></div>
    <div
      v-show="current.key === 'renaming-rules' || current.key === 'tags'"
      class="settings-section"
    >
      <RulesSettings
        :key="generation"
        :section="current.key === 'tags' ? 'tags' : 'renaming-rules'"
      />
    </div>
    <div v-show="current.key === 'view'" class="settings-section">
      <ViewsSettings :key="generation" />
      <ViewSettings :key="generation" />
    </div>
    <div v-show="current.key === 'theme'" class="settings-section">
      <ThemeSettings :key="generation" />
    </div>
    <div v-show="current.key === 'updates'" class="settings-section">
      <UpdatesSettings :key="generation" />
    </div>
    <div v-show="current.key === 'import-export'" class="settings-section">
      <ImportExportSettings @imported="generation++" />
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute } from 'vue-router'

import GeneralSettings from '../components/settings/GeneralSettings.vue'
import GitSettings from '../components/settings/GitSettings.vue'
import ImportExportSettings from '../components/settings/ImportExportSettings.vue'
import RulesSettings from '../components/settings/RulesSettings.vue'
import ThemeSettings from '../components/settings/ThemeSettings.vue'
import ToolsSettings from '../components/settings/ToolsSettings.vue'
import UpdatesSettings from '../components/settings/UpdatesSettings.vue'
import ViewsSettings from '../components/settings/ViewsSettings.vue'
import ViewSettings from '../components/settings/ViewSettings.vue'
import { settingsSectionOf, settingsSections } from '../settings/settings-sections'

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
