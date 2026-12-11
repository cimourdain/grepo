<!--
  The collapsible documentation of the advanced mode of a custom theme: how the CSS is written, and
  every variable with what it colors.

  Usage:
    <ThemeVariablesHelp />
-->
<template>
  <details class="theme-help">
    <summary>Available variables</summary>
    <p>
      Write <code>name: value;</code> declarations, inside <code>:root { … }</code> or alone;
      <code>/* comments */</code> are allowed. A value is a hex color (<code>#rrggbb</code>,
      <code>#rrggbbaa</code>) or <code>rgb()</code> / <code>rgba()</code>. A variable you don’t set
      keeps the value the form started with. <code>color-scheme</code> is <code>light</code> or
      <code>dark</code>: the system’s controls follow it.
    </p>
    <template v-for="group in themeTokenGroups" :key="group.label">
      <h4>{{ group.label }}</h4>
      <dl>
        <template v-for="(description, token) in group.tokens" :key="token">
          <dt>
            <code>{{ token }}</code>
          </dt>
          <dd>{{ description }}</dd>
        </template>
      </dl>
    </template>
  </details>
</template>

<script setup lang="ts">
import { themeTokenGroups } from '../../../../shared/themes/theme-tokens'
</script>

<style scoped>
.theme-help summary {
  cursor: pointer;
  font-weight: 600;
}

.theme-help h4 {
  margin: 12px 0 4px;
}

.theme-help dl {
  display: grid;
  grid-template-columns: max-content 1fr;
  gap: 4px 12px;
  margin: 0;
}

.theme-help dd {
  margin: 0;
  color: var(--color-text-muted);
}
</style>
