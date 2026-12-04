<!-- The Pull requests page of the theme preview (`ThemeAppPreview.vue`), with made-up ones. -->
<template>
  <div class="mock-pull-requests">
    <div class="row">
      <span class="field">is:open review-requested:@me</span>
      <span class="button">Search</span>
    </div>
    <span class="muted">3 pull requests found.</span>
    <div v-for="pullRequest in pullRequests" :key="pullRequest.number" class="entry">
      <span>
        <span class="link">{{ pullRequest.title }}</span>
        <span class="muted">#{{ pullRequest.number }}</span>
      </span>
      <div class="row">
        <span class="secondary">{{ pullRequest.author }}</span>
        <span :class="['badge', `badge--${pullRequest.status}`]">{{ pullRequest.status }}</span>
        <span class="badge">backend</span>
      </div>
    </div>
    <span class="error">The search failed: this is what an error looks like.</span>
  </div>
</template>

<script setup lang="ts">
const pullRequests = [
  { number: 42, title: 'Add the cart page', author: 'sam', status: 'success' },
  { number: 43, title: 'Upgrade the build', author: 'alex', status: 'failure' },
  { number: 44, title: 'Cache the catalog', author: 'robin', status: 'pending' }
]
</script>

<style scoped>
.mock-pull-requests,
.entry {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px;
}

.field,
.button {
  padding: 2px 8px;
  border: 1px solid var(--color-border);
  border-radius: 4px;
}

.field {
  flex: 1;
  background: var(--color-background);
  color: var(--color-text);
}

.button {
  background: var(--color-surface-raised);
  color: var(--color-text);
}

.entry {
  gap: 4px;
  padding: 8px;
  border: 1px solid var(--color-border);
  border-radius: 6px;
  background: var(--color-surface);
}

.badge {
  padding: 0 6px;
  border-radius: 8px;
  background: var(--color-neutral-surface);
  color: var(--color-text-muted);
}

.badge--success {
  background: var(--color-success-surface);
  color: var(--color-success-soft);
}

.badge--failure {
  background: var(--color-danger-surface);
  color: var(--color-danger-soft);
}

.badge--pending {
  background: var(--color-warning-surface);
  color: var(--color-warning);
}

.link {
  color: var(--color-accent);
}

.secondary {
  color: var(--color-text-secondary);
}

.muted {
  color: var(--color-text-muted);
}

.error {
  color: var(--color-danger);
}
</style>
