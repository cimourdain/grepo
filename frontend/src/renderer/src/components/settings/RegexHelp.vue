<!--
  The regular expressions help of the rules tabs: a collapsible block, collapsed by default, with
  the basic examples of the search queries.

  Usage:
    <RegexHelp />
-->
<template>
  <details class="regex-help" aria-label="About regular expressions">
    <summary>Regular expressions</summary>
    <p class="settings-hint">
      Every search query of the rules below is a JavaScript regular expression, tested without
      regard to case. It matches when the pattern is found anywhere in the text. Basic examples:
    </p>
    <ul class="regex-examples">
      <li><code>shop</code>: contains “shop”</li>
      <li><code>^shop</code>: starts with “shop”</li>
      <li><code>-web$</code>: ends with “-web”</li>
      <li><code>^(main|master)$</code>: is exactly “main” or “master”</li>
      <li><code>^feature/</code>: starts with “feature/”</li>
      <li><code>^(?!(main|master)$)</code>: is anything but “main” or “master”</li>
      <li><code>shop-(.*)-web</code>: in a replacement, <code>$1</code> is the part between</li>
    </ul>
    <p class="settings-hint">
      There is no <code>!</code> negation: use a negative lookahead <code>(?!…)</code>. Escape
      special characters (<code>. * + ? ( ) [ ] | \</code>) with a backslash to match them
      literally.
    </p>
  </details>
</template>

<style src="./settings-form.css"></style>
<style scoped>
.regex-help {
  padding: 12px;
  border: 1px solid var(--color-border);
  border-radius: 8px;
  background: var(--color-surface);
}

.regex-help summary {
  cursor: pointer;
  font-weight: 600;
}

.regex-help[open] summary {
  margin-bottom: 10px;
}

.regex-examples {
  margin: 0 0 10px;
  padding-left: 20px;
  font-size: 0.9em;
}

.regex-help code {
  font-family: ui-monospace, monospace;
}
</style>
