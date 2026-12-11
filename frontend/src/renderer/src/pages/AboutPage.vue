<!--
  The About page: the application's name and version (the version is that of `package.json`, put
  in the build as `__APP_VERSION__`), then the check for new releases (`UpdatePanel.vue`).
-->
<template>
  <section class="about-page">
    <h2>About</h2>
    <p class="about-name">{{ appName }}</p>
    <p class="about-version">Version {{ appVersion }}</p>
    <UpdatePanel />
  </section>
</template>

<script setup lang="ts">
import { appName } from '../app-identity'
import UpdatePanel from '../components/UpdatePanel.vue'

const appVersion = __APP_VERSION__
</script>

<style scoped>
.about-page {
  padding: 20px 24px;
}

.about-page h2 {
  margin-top: 0;
}

.about-name {
  margin: 0;
  font-size: 1.6em;
  font-weight: 600;
}

.about-version {
  margin: 4px 0 0;
  color: var(--color-text-muted);
}
</style>
