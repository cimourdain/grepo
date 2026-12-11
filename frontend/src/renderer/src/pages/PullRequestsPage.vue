<!--
  The Git → Pull Requests pages (the sidebar shows them while a git profile is logged in).
  - `/git/pull-requests` lists the pull requests fetched with every git profile (Settings → Git →
    the profile's Pull Request panel, the background fetch), with no search query: a filter on the
    text, the status and the profile, and a sort.
  - `/git/pull-requests/<profile>` lists those of one profile, the sidebar's submenu entry named
    by the profile's service icon and name. A GitHub profile also has the search query (a GitHub
    search, the default one looks for the open pull requests awaiting the user's review or made
    by them, with passing checks and no approval): the saved result shows first, and the query is
    only run, and its result only shown (never saved), when the user clicks Search. A search query
    for GitLab and Gitea is a future improvement.

  Each line shows the pull request's title (a link to it) followed by its number, its author,
  its checks' status and its repository (a link to the repository's home page), named by the
  naming rules of Settings → Rules, with the tags the tag rules give it, and, on the page of all
  the profiles, the profile it comes from. When the repository is in the local
  repositories library, its Circleci button (an icon, if it has a `.circleci/` folder) and one button
  per enabled tool of Settings → Tools (VS Code and the custom ones, with their icons) open it.

  A failed search or action shows a readable message; without a logged-in profile, the user is
  told to log in.
-->
<template>
  <section class="pull-requests-page">
    <h2>
      <template v-if="profile">
        <ActionIcon action="git" :provider="profile.service" />
        {{ profile.name }}
      </template>
      <template v-else>Pull Requests</template>
    </h2>
    <form v-if="canSearch" class="pull-requests-search" @submit.prevent="search">
      <input
        v-model="query"
        type="text"
        class="pull-requests-query"
        spellcheck="false"
        aria-label="Search query"
        placeholder="GitHub search query"
      />
      <button type="submit" :disabled="loading">Search</button>
      <button type="button" :disabled="loading" @click="reset">Default query</button>
    </form>
    <p v-else-if="profile" class="pull-requests-message">
      The search query is a GitHub feature: searching the pull requests of
      {{ gitServiceLabels[profile.service] }} is a future improvement. The result of the background
      fetch is shown.
    </p>
    <div v-if="pullRequests.length > 0" class="pull-requests-filters" aria-label="Filters">
      <input
        v-model="filter.text"
        type="search"
        class="pull-requests-filter-text"
        placeholder="Filter: title, #number, author, repository, tag"
        aria-label="Filter the pull requests"
      />
      <select v-model="filter.status" aria-label="Status">
        <option value="all">Any status</option>
        <option v-for="(label, status) in statusLabels" :key="status" :value="status">
          {{ label }}
        </option>
      </select>
      <select v-if="!profile" v-model="filter.profile" aria-label="Profile">
        <option value="all">Every profile</option>
        <option v-for="other in profiles" :key="other.id" :value="other.id">
          {{ other.name }}
        </option>
      </select>
      <select v-model="sort" aria-label="Sort">
        <option v-for="order in pullRequestSorts" :key="order" :value="order">
          Sort: {{ pullRequestSortLabels[order] }}
        </option>
      </select>
    </div>

    <p v-if="error" class="pull-requests-message pull-requests-error" role="alert">{{ error }}</p>
    <p
      v-if="actionMessage"
      class="pull-requests-message"
      :class="{ 'pull-requests-error': actionFailed }"
    >
      {{ actionMessage }}
    </p>
    <p v-if="loading" class="pull-requests-message">Searching…</p>
    <p v-else-if="savedAt && !searched && !error" class="pull-requests-message">
      Saved result of {{ new Date(savedAt).toLocaleString() }} (background fetch): {{ total }} pull
      request{{ total === 1 ? '' : 's'
      }}{{
        total > pullRequests.length ? `, the first ${pullRequests.length} shown` : ''
      }}.<template v-if="canSearch"> Click Search to run the query.</template>
    </p>
    <p v-else-if="!searched && !error" class="pull-requests-message">
      No saved result yet<template v-if="canSearch">: click Search, or fetch</template
      ><template v-else>: fetch</template> in Settings → Git → the profile’s Pull Request panel.
    </p>
    <p v-else-if="searched && !error" class="pull-requests-message">
      {{ total }} pull request{{ total === 1 ? '' : 's' }} found{{
        total > pullRequests.length ? `, the first ${pullRequests.length} shown` : ''
      }}.
    </p>

    <ul v-if="shown.length > 0" class="pull-requests-list">
      <li v-for="pullRequest in shown" :key="pullRequest.url" class="pull-request">
        <div class="pull-request-main">
          <a
            :href="pullRequest.url"
            target="_blank"
            rel="noopener noreferrer"
            class="pull-request-title"
            :title="pullRequest.url"
            >{{ pullRequest.title }}</a
          >
          <span class="pull-request-number">#{{ pullRequest.number }}</span>
          <span class="pull-request-author" title="Author">{{ pullRequest.author || '—' }}</span>
          <span v-if="pullRequest.draft" class="pull-request-badge">draft</span>
          <span
            v-if="!profile && profileOf(pullRequest)"
            class="pull-request-profile"
            :title="`Fetched with the profile ${profileOf(pullRequest)!.name}`"
          >
            <ActionIcon action="git" :provider="profileOf(pullRequest)!.service" />
            {{ profileOf(pullRequest)!.name }}
          </span>
          <span class="pull-request-status" :class="`pull-request-status--${pullRequest.status}`">{{
            statusLabels[pullRequest.status]
          }}</span>
        </div>
        <div class="pull-request-details">
          <a
            :href="pullRequest.repositoryUrl"
            target="_blank"
            rel="noopener noreferrer"
            class="pull-request-repository"
            :title="`${pullRequest.org}/${pullRequest.name}`"
            ><template v-for="(part, index) in pullRequest.nameParts" :key="index"
              ><template v-if="part.type === 'text'">{{ part.text }}</template
              ><img
                v-else-if="part.src"
                :src="part.src"
                class="pull-request-name-image"
                alt=""
                :title="part.path"
              /><span v-else :title="`Image not found: ${part.path}`">?</span>
            </template></a
          >
          <ul v-if="pullRequest.tags.length > 0" class="pull-request-tags" aria-label="Tags">
            <li
              v-for="tag in pullRequest.tags"
              :key="tag"
              class="pull-request-tag"
              :style="tagCss(tag, tagStyles)"
            >
              {{ tag }}
            </li>
          </ul>
          <template v-if="localOf(pullRequest)">
            <button
              v-if="localOf(pullRequest)!.hasCircleci"
              type="button"
              class="pull-request-action"
              aria-label="Circleci"
              title="Open in Circleci"
              @click="run('circleci', localOf(pullRequest)!.path)"
            >
              <ActionIcon action="circleci" />
            </button>
            <button
              v-for="tool in enabledToolActions"
              :key="tool.action"
              type="button"
              class="pull-request-action"
              :aria-label="tool.label"
              :title="`Open in ${tool.label}`"
              @click="run(tool.action, localOf(pullRequest)!.path)"
            >
              <ActionIcon :action="tool.action" :icon="tool.icon" />
            </button>
          </template>
        </div>
      </li>
    </ul>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRoute } from 'vue-router'

import {
  arrangePullRequests,
  DEFAULT_PULL_REQUESTS_QUERY,
  findLocalRepository,
  pullRequestSortLabels,
  pullRequestSorts,
  statusLabels,
  type FoundPullRequest,
  type ListedPullRequest,
  type PullRequestFilter,
  type PullRequestSort
} from '../../../shared/github-pull-requests'
import { canFetch, gitServiceLabels } from '../../../shared/git-profiles'
import { loadProfiles, loggedInProfiles, profiles } from '../git/profiles-client'
import { tagCss, type TagStyle } from '../../../shared/tag-styles'
import type { IpcApi } from '../../../shared/ipc-contract'
import type { Repository } from '../../../shared/repository'
import { actionLabel, type RepositoryActionChoice } from '../../../shared/repository-actions'
import ActionIcon from '../components/ActionIcon.vue'
import { enabledToolActions, loadTools, tools } from '../tools/tools-client'
import { summarizeOutcomes } from '../repos/summarize-outcomes'

/** The main-process API, absent outside the desktop app. */
const api: IpcApi | undefined = (window as { api?: IpcApi }).api

const route = useRoute()

/** The profile whose pull requests the page lists; none for the page of all of them. */
const profile = computed(() => {
  const id = route.params.profile
  return typeof id === 'string' ? profiles.value.find((other) => other.id === id) : undefined
})

/** Whether the search query is offered: for a GitHub profile only. */
const canSearch = computed(() => profile.value !== undefined && canFetch(profile.value.service))

/** What the filters keep, and the order. */
const filter = reactive<PullRequestFilter>({ text: '', status: 'all', profile: 'all' })
const sort = ref<PullRequestSort>('fetched')

const query = ref(DEFAULT_PULL_REQUESTS_QUERY)
const pullRequests = ref<ListedPullRequest[]>([])
/** The colors chosen for tags in Settings, by tag. */
const tagStyles = ref<Record<string, TagStyle>>({})
const total = ref(0)
const loading = ref(false)
/** Whether the list comes from a search run on this page (else from the saved result). */
const searched = ref(false)
/** When the saved result was fetched (ISO 8601); empty when there is none. */
const savedAt = ref('')
const error = ref('')
const actionMessage = ref('')
const actionFailed = ref(false)
const localRepositories = ref<Repository[]>([])

/** The pull requests the filters keep, in the chosen order. */
const shown = computed(() => arrangePullRequests(pullRequests.value, filter, sort.value))

/**
 * Finds the profile a pull request was fetched with.
 *
 * @param pullRequest - the pull request.
 */
function profileOf(pullRequest: ListedPullRequest): (typeof profiles.value)[number] | undefined {
  return profiles.value.find((other) => other.id === pullRequest.profile)
}

/**
 * Finds the local repository of a pull request.
 *
 * @param pullRequest - the pull request.
 */
function localOf(pullRequest: FoundPullRequest): Repository | undefined {
  return findLocalRepository(localRepositories.value, pullRequest.org, pullRequest.name)
}

/** Searches with the query typed. */
async function search(): Promise<void> {
  if (!api || !profile.value) return
  loading.value = true
  error.value = ''
  actionMessage.value = ''
  try {
    const result = await api.searchPullRequests(profile.value.id, query.value)
    searched.value = true
    if (result.success) {
      pullRequests.value = result.pullRequests
      total.value = result.total
    } else {
      pullRequests.value = []
      error.value = result.message
    }
  } catch {
    pullRequests.value = []
    error.value = 'The pull requests couldn’t be searched.'
  } finally {
    loading.value = false
  }
}

/** Goes back to the default query and searches. */
function reset(): Promise<void> {
  query.value = DEFAULT_PULL_REQUESTS_QUERY
  return search()
}

/**
 * Runs an action on a local repository.
 *
 * @param action - the action.
 * @param path - the repository's path.
 */
async function run(action: RepositoryActionChoice, path: string): Promise<void> {
  if (!api) return
  actionFailed.value = false
  try {
    const summary = summarizeOutcomes(await api.runRepositoryAction(action, [path]), tools.value)
    actionFailed.value = summary.done === 0 && summary.problems.length > 0
    actionMessage.value =
      summary.problems.length > 0
        ? summary.problems.join(' ')
        : `${actionLabel(action, tools.value)} done.`
  } catch {
    actionFailed.value = true
    actionMessage.value = `${actionLabel(action, tools.value)} failed.`
  }
}

/** Reads what the page shows: the saved pull requests of the profile, or of all of them. */
async function load(): Promise<void> {
  if (!api) return
  error.value = ''
  searched.value = false
  pullRequests.value = []
  total.value = 0
  savedAt.value = ''
  filter.profile = 'all'
  await loadProfiles()
  if (loggedInProfiles.value.length === 0) {
    error.value = 'Log in to a git service in Settings → Git to see your pull requests.'
    return
  }
  if (route.params.profile && !profile.value) {
    error.value = 'This git profile doesn’t exist (anymore).'
    return
  }
  try {
    await loadTools()
    localRepositories.value = (await api.getRepositories()).repositories
    tagStyles.value = (await api.getRepoRules()).tagStyles
  } catch {
    // Without the local repositories, the lines just have no local buttons.
  }
  // The saved result of the background fetch shows first; a search is only run on demand.
  try {
    const saved = await api.getSavedPullRequests(profile.value?.id ?? null)
    pullRequests.value = saved.pullRequests
    total.value = saved.total
    savedAt.value = saved.searchedAt
    query.value = saved.query !== '' ? saved.query : DEFAULT_PULL_REQUESTS_QUERY
  } catch {
    error.value = 'The saved pull requests couldn’t be read.'
  }
}

onMounted(load)
// The sidebar's entries open this page on another profile.
watch(() => route.params.profile, load)
</script>

<style scoped>
.pull-requests-page h2 {
  display: flex;
  align-items: center;
  gap: 8px;
}

.pull-requests-page {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 20px 24px;
}

.pull-requests-page h2 {
  margin: 0;
}

.pull-requests-filters {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.pull-requests-filters input,
.pull-requests-filters select {
  padding: 5px 10px;
  border: 1px solid var(--color-border);
  border-radius: 5px;
  background: var(--color-background);
  color: var(--color-text);
}

.pull-requests-filter-text {
  flex: 1 1 260px;
}

.pull-request-profile {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  color: var(--color-text-muted);
  font-size: 0.85em;
}

.pull-requests-search {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.pull-requests-query {
  flex: 1 1 400px;
  padding: 6px 10px;
  border: 1px solid var(--color-border);
  border-radius: 5px;
  background: var(--color-background);
  color: var(--color-text);
  font-family: ui-monospace, monospace;
}

.pull-requests-search button,
.pull-request-action {
  display: inline-flex;
  align-items: center;
  padding: 5px 10px;
  border: 1px solid var(--color-border);
  border-radius: 5px;
  background: var(--color-surface-raised);
  color: var(--color-text);
  cursor: pointer;
}

.pull-requests-search button:disabled {
  opacity: 0.5;
  cursor: default;
}

.pull-requests-message {
  margin: 0;
  color: var(--color-text-muted);
}

.pull-requests-error {
  color: var(--color-danger);
}

.pull-requests-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.pull-request {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 10px 12px;
  border: 1px solid var(--color-border);
  border-radius: 8px;
  background: var(--color-surface);
}

.pull-request-main,
.pull-request-details {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
}

.pull-request-title {
  color: var(--color-accent);
  font-weight: 600;
  overflow-wrap: anywhere;
}

.pull-request-author {
  color: var(--color-text-secondary);
  font-size: 0.9em;
}

.pull-request-number {
  color: var(--color-text-muted);
}

.pull-request-name-image {
  height: 1.2em;
  width: auto;
  vertical-align: middle;
}

.pull-request-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.pull-request-tag {
  padding: 0 8px;
  border-radius: 999px;
  font-size: 0.85em;
}

.pull-request-details {
  color: var(--color-text-secondary);
  font-size: 0.9em;
}

.pull-request-repository {
  color: var(--color-accent);
}

.pull-request-badge,
.pull-request-status {
  padding: 0 8px;
  border-radius: 999px;
  background: var(--color-neutral-surface);
  color: var(--color-text-muted);
  font-size: 0.8em;
}

.pull-request-status--success {
  background: var(--color-success-surface);
  color: var(--color-success-soft);
}

.pull-request-status--failure,
.pull-request-status--error {
  background: var(--color-danger-surface);
  color: var(--color-danger-soft);
}

.pull-request-status--pending {
  background: var(--color-warning-surface);
  color: var(--color-warning);
}
</style>
