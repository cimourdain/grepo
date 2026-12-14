<!--
  The About page: the application's name and version (the version is that of `package.json`, put
  in the build as `__APP_VERSION__`), and the links to the repository and to the documentation
  site. The updates are in Settings → Updates.
-->
<template>
  <section class="about-page">
    <h2>About</h2>
    <p class="about-name">{{ appName }}</p>
    <p class="about-version">Version {{ appVersion }}</p>
    <ul class="about-links">
      <li>
        <a :href="repositoryUrl" target="_blank" rel="noreferrer">Repository</a>
      </li>
      <li>
        <a :href="documentationUrl" target="_blank" rel="noreferrer">Documentation</a>
      </li>
    </ul>
  </section>
</template>

<script setup lang="ts">
import { appName } from '../app-identity'

const appVersion = __APP_VERSION__
/** The GitHub repository of the application. */
const repositoryUrl = 'https://github.com/cimourdain/grepo'
/** The documentation site, on GitHub Pages. */
const documentationUrl = 'https://cimourdain.github.io/grepo/'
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

.about-links {
  margin: 16px 0 0;
  padding-left: 20px;
}
</style>
