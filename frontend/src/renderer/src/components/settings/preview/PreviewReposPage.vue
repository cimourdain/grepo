<!-- The Repos page of the theme preview (`ThemeAppPreview.vue`), with made-up repositories. -->
<template>
  <div class="mock-repos">
    <div class="row">
      <span class="button">Rx</span>
      <span class="field field--focus">Search</span>
      <span class="button button--primary">Run</span>
      <span class="button button--hover">Sort</span>
    </div>
    <div class="row">
      <span class="check">✓</span><span class="muted">unset</span>
      <span class="check check--only">✓</span><span class="muted">only</span>
      <span class="check check--exclude">✕</span><span class="muted">exclude</span>
    </div>
    <span class="warning">1 folder couldn’t be read</span>
    <div class="cards">
      <div class="card">
        <strong>Shop web</strong>
        <span class="secondary">acme / shop-web</span>
        <span class="muted">shop/web</span>
        <div class="row">
          <span class="badge badge--pull-requests">2 PRs</span>
          <span class="badge">draft</span>
        </div>
        <div class="row">
          <span class="button"><span class="icon"></span></span>
          <span class="button"><span class="icon icon--ring"></span></span>
          <span class="button button--on"><span class="icon icon--tool"></span></span>
          <span class="button button--all">All</span>
        </div>
      </div>
      <div class="card card--hover">
        <strong>Payments <span class="warning">?</span></strong>
        <span class="secondary">under the pointer</span>
        <span class="link">Fix the checkout total</span>
      </div>
      <div class="card card--selected">
        <strong>Billing</strong><span class="muted">selected</span>
      </div>
      <div class="menu">
        <span>View menu</span>
        <span class="menu-entry">Show branch</span>
      </div>
    </div>
  </div>
</template>

<style scoped>
.mock-repos,
.card {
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

.cards {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 6px;
}

.field,
.button {
  padding: 2px 8px;
  border: 1px solid var(--color-border);
  border-radius: 4px;
}

.field {
  flex: 1;
  background: var(--color-surface);
  color: var(--color-text);
}

.field--focus {
  outline: 1px solid var(--color-accent);
}

.button {
  background: var(--color-surface-raised);
  color: var(--color-text-secondary);
}

.button--hover,
.button--on {
  background: var(--color-surface-active);
  color: var(--color-text);
}

.icon {
  display: inline-block;
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: currentColor;
}

.icon--ring {
  border: 2px solid currentColor;
  background: none;
  box-sizing: border-box;
}

.icon--tool {
  border-radius: 2px;
}

.button--primary {
  border-color: var(--color-accent);
  background: var(--color-accent);
  color: var(--color-on-accent);
}

.button--all {
  border-color: var(--color-accent);
  background: var(--color-accent-surface);
  color: var(--color-accent);
}

.check {
  width: 14px;
  height: 14px;
  border: 1px solid var(--color-border-strong);
  border-radius: 3px;
  line-height: 14px;
  text-align: center;
  color: transparent;
}

.check--only {
  border-color: var(--color-success-strong);
  background: var(--color-success-strong);
  color: var(--color-on-solid);
}

.check--exclude {
  border-color: var(--color-danger-strong);
  background: var(--color-danger-strong);
  color: var(--color-on-solid);
}

.card {
  gap: 4px;
  padding: 8px;
  border: 1px solid var(--color-border);
  border-radius: 6px;
  background: var(--color-surface);
}

.card--hover {
  border-color: var(--color-border-strong);
  background: var(--color-surface-hover);
}

.card--selected {
  border-color: var(--color-accent);
}

.badge {
  padding: 0 6px;
  border-radius: 8px;
  background: var(--color-neutral-surface);
  color: var(--color-text-muted);
}

.badge--pull-requests {
  background: var(--color-pull-request-surface);
  color: var(--color-on-pull-request-surface);
}

.menu {
  display: flex;
  flex-direction: column;
  align-self: start;
  gap: 4px;
  padding: 8px;
  border: 1px solid var(--color-border);
  border-radius: 6px;
  background: var(--color-surface);
  box-shadow: 0 8px 24px var(--color-shadow);
}

.menu-entry {
  padding: 2px 4px;
  border-radius: 4px;
  background: var(--color-neutral-surface);
}

.secondary {
  color: var(--color-text-secondary);
}

.muted {
  color: var(--color-text-muted);
}

.link {
  color: var(--color-accent);
}

.warning {
  color: var(--color-warning);
}
</style>
