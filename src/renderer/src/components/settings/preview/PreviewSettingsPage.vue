<!-- The Settings page of the theme preview (`ThemeAppPreview.vue`): forms, tabs and messages. -->
<template>
  <div class="mock-settings">
    <div class="tabs">
      <span class="tab tab--selected">Github</span>
      <span class="tab">Rules <span class="count">3</span></span>
    </div>
    <strong>Repositories</strong>
    <span class="muted">A hint explaining the field below.</span>
    <span class="field">/home/me/code</span>
    <span class="field field--invalid">an invalid value</span>
    <div class="row">
      <input type="checkbox" tabindex="-1" />
      <select tabindex="-1">
        <option>System controls</option>
      </select>
    </div>
    <div class="row">
      <span class="button button--primary">Save</span>
      <span class="button">Cancel</span>
      <span class="button button--hover">Hovered</span>
    </div>
    <div class="entry">
      <span>acme/shop-web</span>
      <span class="badge badge--cloned">Cloned</span>
    </div>
    <div class="entry">
      <span>acme/payments</span>
      <span class="badge badge--missing">Not cloned</span>
    </div>
    <span class="success">Saved.</span>
    <span class="warning">Not saved: a value is missing.</span>
    <span class="error">The settings couldn’t be saved.</span>
  </div>
</template>

<style scoped>
.mock-settings {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.tabs,
.row,
.entry {
  display: flex;
  align-items: center;
  gap: 6px;
}

.tabs {
  border-bottom: 1px solid var(--color-border);
}

.tab {
  padding: 2px 6px;
  border-bottom: 2px solid transparent;
  color: var(--color-text-muted);
}

.tab--selected {
  border-bottom-color: var(--color-accent);
  color: var(--color-text);
}

.count {
  padding: 0 4px;
  border-radius: 8px;
  background: var(--color-neutral-surface);
  color: var(--color-text);
}

.field,
.button {
  padding: 2px 8px;
  border: 1px solid var(--color-border);
  border-radius: 4px;
}

.field {
  background: var(--color-surface);
  color: var(--color-text);
}

.field--invalid {
  border-color: var(--color-danger);
}

.button {
  background: var(--color-surface-raised);
  color: var(--color-text);
}

.button--hover {
  background: var(--color-surface-active);
}

.button--primary {
  border-color: var(--color-accent);
  background: var(--color-accent);
  color: var(--color-on-accent);
}

.entry {
  justify-content: space-between;
  padding: 4px 8px;
  border: 1px solid var(--color-border);
  border-radius: 6px;
  background: var(--color-surface);
}

.badge {
  padding: 0 6px;
  border-radius: 8px;
}

.badge--cloned {
  background: var(--color-success-surface);
  color: var(--color-success);
}

.badge--missing {
  background: var(--color-warning-surface);
  color: var(--color-warning);
}

.muted {
  color: var(--color-text-muted);
}

.success {
  color: var(--color-success);
}

.warning {
  color: var(--color-warning);
}

.error {
  color: var(--color-danger);
}
</style>
