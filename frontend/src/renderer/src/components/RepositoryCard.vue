<!--
  One repository of the Repos grid: a checkbox selecting it for the action menu, its clean name
  as the title, its tags, its org and its name (two lines), its current branch (hidden by default), its local path (without the local repositories path of the settings), and the buttons (the attributes the page's
  View menu hides are left out: org, name, branch, tags, buttons) running an action on this
  repository only: its git provider's page (the icon of GitHub, GitLab, Gitea, or a git icon for another host, found from the remote) and Circleci (icons), one button per enabled tool of Settings → Tools (VS Code and the custom ones, with their icons) and All (which opens everything). A repository the last Github → Pull Requests
  search found pull requests in shows their count as the first tag (light yellow), and its pull requests button lists them
  as links.

  Usage:
    <RepositoryCard :repository="repository" :selected="false" @toggle="…" @run="…" />
-->
<template>
  <article class="repository-card" :class="{ 'repository-card--selected': selected }">
    <header class="repository-card-header">
      <input
        type="checkbox"
        class="repository-card-select"
        :checked="selected"
        :aria-label="`Select ${repository.cleanName}`"
        @change="emit('toggle')"
      />
      <h3 class="repository-card-title" :title="repository.cleanName">
        <template v-for="(part, index) in repository.cleanParts" :key="index">
          <template v-if="part.type === 'text'">{{ part.text }}</template>
          <img
            v-else-if="part.src"
            :src="part.src"
            class="repository-card-title-image"
            alt=""
            :title="part.path"
          />
          <span
            v-else
            class="repository-card-title-missing"
            :title="`Image not found: ${part.path}`"
            >?</span
          >
        </template>
      </h3>
    </header>
    <div v-if="attributes.org || attributes.name" class="repository-card-identity">
      <p v-if="attributes.org" class="repository-card-attribute repository-card-org" title="Org">
        {{ repository.github?.org ?? '—' }}
      </p>
      <p
        v-if="attributes.name"
        class="repository-card-attribute repository-card-name"
        title="Repository name"
      >
        {{ repository.github?.name ?? repository.folderName }}
      </p>
    </div>
    <p
      v-if="attributes.branch"
      class="repository-card-attribute repository-card-branch"
      title="Current branch"
    >
      <template v-if="repository.branchParts.length > 0">
        <template v-for="(part, index) in repository.branchParts" :key="index">
          <template v-if="part.type === 'text'">{{ part.text }}</template>
          <img
            v-else-if="part.src"
            :src="part.src"
            class="repository-card-title-image"
            alt=""
            :title="part.path"
          />
          <span
            v-else
            class="repository-card-title-missing"
            :title="`Image not found: ${part.path}`"
            >?</span
          >
        </template>
      </template>
      <template v-else>—</template>
    </p>
    <ul
      v-if="attributes.tags && (repository.tags.length > 0 || repository.pullRequests.length > 0)"
      class="repository-card-tags"
      aria-label="Tags"
    >
      <li
        v-if="repository.pullRequests.length > 0"
        class="repository-card-tag repository-card-tag--pull-requests"
        :title="`${repository.pullRequests.length} open pull request(s) in the last Github → Pull Requests search`"
      >
        {{ repository.pullRequests.length }}
        {{ repository.pullRequests.length === 1 ? 'PR' : 'PRs' }}
      </li>
      <li
        v-for="tag in repository.tags"
        :key="tag"
        class="repository-card-tag"
        :style="tagCss(tag, tagStyles)"
      >
        {{ tag }}
      </li>
    </ul>
    <p class="repository-card-path" :title="repository.path">
      {{ stripBasePath(repository.path, basePaths) }}
    </p>
    <div v-if="attributes.buttons" class="repository-card-actions">
      <button
        type="button"
        class="repository-card-action repository-card-action--icon repository-card-action--git"
        :aria-label="gitLabel"
        :title="`Open in ${gitLabel}`"
        @click="emit('run', 'git')"
      >
        <ActionIcon action="git" :provider="provider" />
      </button>
      <button
        type="button"
        class="repository-card-action repository-card-action--icon repository-card-action--circleci"
        aria-label="Circleci"
        title="Open in Circleci"
        @click="emit('run', 'circleci')"
      >
        <ActionIcon action="circleci" />
      </button>
      <button
        v-for="tool in enabledToolActions"
        :key="tool.action"
        type="button"
        class="repository-card-action repository-card-action--icon repository-card-action--tool"
        :aria-label="tool.label"
        :title="`Open in ${tool.label}`"
        @click="emit('run', tool.action)"
      >
        <ActionIcon :action="tool.action" :icon="tool.icon" />
      </button>
      <button
        type="button"
        class="repository-card-action repository-card-action--all"
        title="Open in every tool"
        @click="emit('run', ALL_ACTION)"
      >
        All
      </button>
      <button
        v-if="githubLoggedIn && repository.github"
        type="button"
        class="repository-card-action repository-card-action--pull-requests"
        :class="{ 'repository-card-action--on': pullRequestsOpen }"
        aria-label="Pull requests"
        title="Pull requests of the last Github → Pull Requests search"
        :aria-expanded="pullRequestsOpen"
        @click="pullRequestsOpen = !pullRequestsOpen"
      >
        <GitMergeIcon />
      </button>
    </div>
    <div
      v-if="pullRequestsOpen"
      class="repository-card-pull-requests"
      role="region"
      aria-label="Pull requests"
    >
      <p v-if="repository.pullRequests.length === 0" class="repository-card-pr-message">
        No pull request in the last Github → Pull Requests search.
      </p>
      <ul v-else class="repository-card-pr-list">
        <li v-for="pullRequest in repository.pullRequests" :key="pullRequest.number">
          <a
            :href="pullRequest.url"
            target="_blank"
            rel="noopener noreferrer"
            :title="pullRequest.url"
          >
            #{{ pullRequest.number }} {{ pullRequest.title }}
          </a>
          <span v-if="pullRequest.draft" class="repository-card-pr-draft">draft</span>
        </li>
      </ul>
    </div>
  </article>
</template>

<script setup lang="ts">
import { stripBasePath } from '../../../shared/app-settings'
import { defaultAttributes, type ViewAttributes } from '../../../shared/repo-views'
import { computed, ref } from 'vue'

import GitMergeIcon from './icons/GitMergeIcon.vue'
import { tagCss, type TagStyle } from '../../../shared/tag-styles'
import { gitProviderLabels, gitProviderOf, type Repository } from '../../../shared/repository'
import { ALL_ACTION, type RepositoryActionChoice } from '../../../shared/repository-actions'
import { enabledToolActions } from '../tools/tools-client'
import ActionIcon from './ActionIcon.vue'

const props = withDefaults(
  defineProps<{
    repository: Repository
    /** Whether it is selected for the action menu. */
    selected: boolean
    /** Which attributes the card shows; all by default. */
    attributes?: ViewAttributes
    /** The colors chosen for tags in Settings, by tag; the others get an automatic color. */
    tagStyles?: Record<string, TagStyle>
    /** The local repositories paths (settings): stripped from the path the card shows. */
    basePaths?: string[]
    /** Whether the user is logged in to GitHub: the pull requests button needs it. */
    githubLoggedIn?: boolean
  }>(),
  {
    attributes: () => defaultAttributes(),
    tagStyles: () => ({}),
    basePaths: () => [],
    githubLoggedIn: false
  }
)

const pullRequestsOpen = ref(false)

/** The repository's git provider, told by its remote's host. */
const provider = computed(() => gitProviderOf(props.repository.remoteUrl))
/** What the provider is called: the git button's name. */
const gitLabel = computed(() => gitProviderLabels[provider.value])

const emit = defineEmits<{
  toggle: []
  /** One of the card's buttons was clicked. */
  run: [action: RepositoryActionChoice]
}>()
</script>

<style scoped>
.repository-card {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
  padding: 12px;
  border: 1px solid var(--color-border);
  border-radius: 8px;
  background: var(--color-surface);
}

.repository-card:hover {
  background: var(--color-surface-hover);
  border-color: var(--color-border-strong);
}

.repository-card--selected {
  border-color: var(--color-accent);
}

.repository-card-header {
  display: flex;
  align-items: center;
  gap: 8px;
}

.repository-card-title {
  display: flex;
  align-items: center;
  gap: 5px;
  margin: 0;
  font-size: 1.05em;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.repository-card-title-image {
  height: 1.3em;
  width: auto;
  flex-shrink: 0;
}

.repository-card-title-missing {
  color: var(--color-warning);
}

.repository-card-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.repository-card-tag {
  padding: 1px 8px;
  border-radius: 999px;
  font-size: 0.78em;
}

.repository-card-identity {
  display: flex;
  flex-direction: column;
  gap: 2px;
  margin: 0;
}

.repository-card-attribute {
  margin: 0;
  overflow: hidden;
  color: var(--color-text-secondary);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.repository-card-branch {
  font-family: ui-monospace, monospace;
  font-size: 0.85em;
}

.repository-card-path {
  margin: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.repository-card-path {
  color: var(--color-text-muted);
  font-family: ui-monospace, monospace;
  font-size: 0.8em;
}

.repository-card-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 4px;
}

.repository-card-action {
  padding: 4px 10px;
  border: 1px solid var(--color-border);
  border-radius: 5px;
  background: var(--color-surface-raised);
  color: var(--color-text-secondary);
  cursor: pointer;
}

.repository-card-action--icon {
  display: inline-flex;
  align-items: center;
  padding: 4px 8px;
}

.repository-card-action:hover {
  background: var(--color-surface-active);
  color: var(--color-text);
}

.repository-card-action--pull-requests {
  display: inline-flex;
  align-items: center;
  padding: 4px 8px;
}

.repository-card-action--on {
  background: var(--color-surface-active);
  color: var(--color-text);
}

.repository-card-pull-requests {
  padding-top: 6px;
  border-top: 1px solid var(--color-border);
  font-size: 0.9em;
}

.repository-card-pr-message {
  margin: 0;
  color: var(--color-text-muted);
}

.repository-card-tag--pull-requests {
  background: var(--color-pull-request-surface);
  color: var(--color-on-pull-request-surface);
}

.repository-card-pr-list {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.repository-card-pr-list a {
  color: var(--color-accent);
  overflow-wrap: anywhere;
}

.repository-card-pr-draft {
  margin-left: 6px;
  padding: 0 6px;
  border-radius: 999px;
  background: var(--color-neutral-surface);
  color: var(--color-text-muted);
  font-size: 0.8em;
}

.repository-card-action--all {
  background: var(--color-accent-surface);
  color: var(--color-accent);
  border-color: var(--color-accent);
}
</style>
