<!--
  Persistent sidebar, rendered once by `App.vue`: the Repos entry (book icon), with the presets
  whose sidebar setting is on listed under it (each opening Repos on that preset), the Git entry
  (git icon, only while a git profile is logged in) with its Pull Requests page (all the profiles'
  pull requests) under it, then one entry per logged-in profile (its service's icon and its name)
  for the pull requests of that profile, and, at the
  bottom, the Settings entry (gear icon) and, after it, the About entry (info icon). While a newer
  release is known, an "update" tag follows the Updates entry of the Settings submenu, and the
  Settings entry too while the submenu is folded. The Settings entry is not a page: it is a button
  folding and unfolding its submenu, one entry per section of the Settings page (collapsed by
  default, unfolded on its own when a Settings page is opened). The current page's entry has the
  active background (`--color-nav-active`); the Settings one only while it is folded.
-->
<template>
  <nav class="sidebar" aria-label="Main">
    <div class="sidebar-top">
      <RouterLink to="/repos" class="sidebar-link" :class="{ 'sidebar-link--active': reposActive }">
        <!-- eslint-disable-next-line vue/no-v-html -- static, developer-authored icon markup -->
        <span class="sidebar-icon" v-html="icons.book"></span>
        <span class="sidebar-label">Repos</span>
      </RouterLink>
      <div v-if="sidebarPresets.length > 0" class="sidebar-children">
        <RouterLink
          v-for="preset in sidebarPresets"
          :key="preset.name"
          :to="presetRoute(preset.name)"
          class="sidebar-link sidebar-child"
          :class="{ 'sidebar-link--active': activePreset === preset.name }"
        >
          <span class="sidebar-label">{{ presetSidebarLabel(preset) }}</span>
        </RouterLink>
      </div>
      <template v-if="loggedInProfiles.length > 0">
        <RouterLink
          to="/git/pull-requests"
          class="sidebar-link"
          :class="{
            'sidebar-link--active': route.name === 'git-pull-requests' && !route.params.profile
          }"
        >
          <!-- eslint-disable-next-line vue/no-v-html -- static, developer-authored icon markup -->
          <span class="sidebar-icon" v-html="icons.git"></span>
          <span class="sidebar-label">Git</span>
        </RouterLink>
        <div class="sidebar-children">
          <RouterLink
            to="/git/pull-requests"
            class="sidebar-link sidebar-child"
            :class="{
              'sidebar-link--active': route.name === 'git-pull-requests' && !route.params.profile
            }"
          >
            <span class="sidebar-label">Pull Requests</span>
          </RouterLink>
          <RouterLink
            v-for="profile in loggedInProfiles"
            :key="profile.id"
            :to="`/git/pull-requests/${profile.id}`"
            class="sidebar-link sidebar-child sidebar-profile"
            :class="{
              'sidebar-link--active':
                route.name === 'git-pull-requests' && route.params.profile === profile.id
            }"
            :title="`Pull requests of ${profile.name}`"
          >
            <ActionIcon action="git" :provider="profile.service" />
            <span class="sidebar-label">{{ profile.name }}</span>
          </RouterLink>
        </div>
      </template>
    </div>
    <div class="sidebar-bottom">
      <button
        type="button"
        class="sidebar-link sidebar-toggle"
        :class="{ 'sidebar-link--active': settingsActive && !settingsOpen }"
        :aria-label="update && !settingsOpen ? 'Settings: update available' : 'Settings'"
        :title="
          update && !settingsOpen ? `Version ${update.latestVersion} is available` : 'Settings'
        "
        aria-controls="sidebar-settings-menu"
        :aria-expanded="settingsOpen"
        @click="settingsOpen = !settingsOpen"
      >
        <!-- eslint-disable-next-line vue/no-v-html -- static, developer-authored icon markup -->
        <span class="sidebar-icon" v-html="icons.settings"></span>
        <span class="sidebar-label">Settings</span>
        <span v-if="update && !settingsOpen" class="sidebar-tag">update</span>
        <svg
          class="sidebar-chevron"
          :class="{ 'sidebar-chevron--open': settingsOpen }"
          viewBox="0 0 24 24"
          width="12"
          height="12"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          aria-hidden="true"
        >
          <path d="M9 6l6 6-6 6" />
        </svg>
      </button>
      <div v-show="settingsOpen" id="sidebar-settings-menu" class="sidebar-children">
        <RouterLink
          v-for="section in settingsSections"
          :key="section.key"
          :to="`/settings/${section.key}`"
          class="sidebar-link sidebar-child"
          :class="{ 'sidebar-link--active': settingsActive && settingsSection === section.key }"
        >
          <span class="sidebar-label">{{ section.label }}</span>
          <span v-if="update && section.key === 'updates'" class="sidebar-tag">update</span>
        </RouterLink>
      </div>
      <RouterLink
        to="/about"
        class="sidebar-link"
        :class="{ 'sidebar-link--active': route.name === 'about' }"
        aria-label="About"
        title="About"
      >
        <!-- eslint-disable-next-line vue/no-v-html -- static, developer-authored icon markup -->
        <span class="sidebar-icon" v-html="icons.about"></span>
        <span class="sidebar-label">About</span>
      </RouterLink>
    </div>
  </nav>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'

import { presetRoute, presetSidebarLabel } from '../../../shared/repository-presets'
import { sidebarPresets } from '../presets/preset-client'
import { loadProfiles, loggedInProfiles } from '../git/profiles-client'
import { useAvailableUpdate } from '../updates/use-available-update'
import { settingsSectionOf, settingsSections } from '../settings/settings-sections'
import ActionIcon from './ActionIcon.vue'
import { icons } from './icons'

const route = useRoute()
const update = useAvailableUpdate()

/** The preset the Repos page is open on, `null` elsewhere. */
const activePreset = computed(() =>
  route.name === 'repos-preset' ? String(route.params.presetName) : null
)

// Read again at each navigation: the profiles log in and out in Settings.
watch(() => route.fullPath, loadProfiles, { immediate: true })

/** Whether a Settings page is the current one. */
const settingsActive = computed(() => route.name === 'settings')

/** The Settings section shown, when a Settings page is the current one. */
const settingsSection = computed(() => settingsSectionOf(route.params.tab))

/** Whether the Settings submenu is unfolded: folded by default. */
const settingsOpen = ref(false)

// A link elsewhere in the app can open a Settings page (e.g. "Settings → Rules"): show where it is.
watch(
  settingsActive,
  (active) => {
    if (active) settingsOpen.value = true
  },
  { immediate: true }
)

/** Whether Repos itself (not one of its presets) is the current page. */
const reposActive = computed(() => route.name === 'repos')
</script>

<style scoped>
.sidebar {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 4px;
  width: 200px;
  flex-shrink: 0;
  box-sizing: border-box;
  padding: 12px 8px;
  background: var(--color-surface);
  border-right: 1px solid var(--color-border);
  overflow-y: auto;
}

.sidebar-bottom {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.sidebar-top {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.sidebar-link {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 10px;
  border-radius: 6px;
  color: var(--color-text-secondary);
  text-decoration: none;
}

.sidebar-toggle {
  width: 100%;
  border: none;
  background: none;
  font: inherit;
  text-align: left;
  cursor: pointer;
}

.sidebar-link:hover {
  background: var(--color-surface-hover);
  color: var(--color-text);
}

.sidebar-link--active,
.sidebar-link--active:hover {
  background: var(--color-nav-active);
  color: var(--color-on-nav-active);
}

.sidebar-chevron {
  margin-left: auto;
  flex-shrink: 0;
  transition: transform 0.15s ease;
}

.sidebar-chevron--open {
  transform: rotate(90deg);
}

.sidebar-profile {
  gap: 8px;
}

.sidebar-icon {
  display: inline-flex;
}

.sidebar-children {
  display: flex;
  flex-direction: column;
  gap: 2px;
  margin-left: 18px;
  padding-left: 8px;
  border-left: 1px solid var(--color-border);
}

.sidebar-child {
  padding: 5px 10px;
  font-size: 0.9em;
}

.sidebar-tag {
  margin-left: auto;
  padding: 1px 7px;
  border: 1px solid var(--color-accent);
  border-radius: 999px;
  background: var(--color-accent-surface);
  color: var(--color-accent);
  font-size: 0.75em;
  font-weight: 600;
}

.sidebar-label {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
