<!--
  The Renaming rules and Tags tabs of Settings, three parts saved together, by themselves (no Save
  button). One component holds them all, so that a save never overwrites the other tab's rules; the
  `section` prop tells which tab is shown (Renaming rules: the naming and branch rules; Tags: the
  tags rules), each with the collapsed regular expressions help (`RegexHelp`):

  - Naming rules: define the repository name displayed in the repositories page. Each rule has a search query (a regular
    expression, case-insensitive) and a replacement, a text (`$1`… are the query's groups), a local
    image file (chosen with the file dialog) or a remote image (its https address). Rules apply in order, each on the result of the
    previous one. A "Try a name" field shows the result for any repository name (an image shows as
    ⟨image⟩).
    Naming rules always apply to the repository's name (without its org).
  - Branch rules: the same, to customize the branch name the cards show (the Branch attribute);
    they apply to the current branch, which is otherwise shown as it is.
  - Tags rules: give tags to repositories. Each rule has a search query, a target selector (what
    the query is tested on: repo name, org/repo name, org, or local path), and the tags (separated by commas) a match gives; several rules can match.

  The rules are saved after a short pause once they are valid (a search query that is a valid
  regular expression, an image chosen, tags given); what keeps them from being saved is said under
  the rules. The Repos page then shows the new names, tags and tag styles at once.
  Each tag of a tag rule has a button styling it (`TagStyleDialog`).
-->
<template>
  <section class="settings-tab">
    <div class="settings-tab">
      <div v-show="shows('renaming-rules')" class="settings-tab">
        <RegexHelp />

        <section class="rules-section" aria-label="Naming rules">
          <h4>Naming rules</h4>
          <p class="settings-hint">
            Define the repository name displayed in the repositories page (the card's title), built
            from the repository's folder name. Search queries are regular expressions, applied in
            order, each on the result of the previous one; the replacement is a text or an image.
            Dashes and underscores then separate the words, each starting with a capital letter.
          </p>
          <p v-if="namingRules.length === 0" class="settings-hint">No naming rules.</p>
          <ul class="rule-list">
            <li v-for="(rule, index) in namingRules" :key="index" class="rule naming-rule">
              <input
                v-model="rule.search"
                type="text"
                class="rule-search"
                :class="{ 'rule-search--invalid': !isValidRegex(rule.search) }"
                placeholder="Search query (regex)"
                spellcheck="false"
                :aria-label="`Naming rule ${index + 1} search query`"
              />
              <span aria-hidden="true">→</span>
              <select v-model="rule.type" :aria-label="`Naming rule ${index + 1} replacement type`">
                <option value="text">Text</option>
                <option value="image">Local Image</option>
                <option value="remote-image">Remote Image</option>
              </select>
              <input
                v-model="rule.value"
                type="text"
                class="rule-value"
                :placeholder="valuePlaceholders[rule.type]"
                spellcheck="false"
                :aria-label="`Naming rule ${index + 1} replacement`"
              />
              <template v-if="rule.type !== 'text'">
                <button v-if="rule.type === 'image'" type="button" @click="browse(rule)">
                  Browse…
                </button>
                <button
                  v-else
                  type="button"
                  class="rule-image-reload"
                  title="Download the image again"
                  :disabled="!isRemoteImageUrl(rule.value) || reloading.has(rule.value)"
                  @click="reload(rule.value)"
                >
                  {{ reloading.has(rule.value) ? 'Reloading…' : 'Reload' }}
                </button>
                <img
                  v-if="previews[rule.value]"
                  :src="previews[rule.value]!"
                  class="rule-image-preview"
                  alt="Replacement image"
                />
                <span v-else-if="rule.value" class="rule-image-missing" title="Image not readable"
                  >?</span
                >
                <span
                  v-if="rule.type === 'remote-image' && reloadFailures.has(rule.value)"
                  class="rule-image-missing"
                  role="alert"
                  >The download failed.</span
                >
              </template>
              <span class="rule-moves">
                <button
                  type="button"
                  :disabled="index === 0"
                  aria-label="Move up"
                  @click="move(namingRules, index, -1)"
                >
                  ↑
                </button>
                <button
                  type="button"
                  :disabled="index === namingRules.length - 1"
                  aria-label="Move down"
                  @click="move(namingRules, index, 1)"
                >
                  ↓
                </button>
                <button
                  type="button"
                  aria-label="Delete rule"
                  @click="namingRules.splice(index, 1)"
                >
                  Delete
                </button>
              </span>
            </li>
          </ul>
          <button type="button" class="settings-button" @click="addNamingRule">
            Add a naming rule
          </button>
          <label class="settings-field">
            <span>Try a repository name</span>
            <input
              v-model="sampleName"
              type="text"
              spellcheck="false"
              placeholder="shop-checkout-payment-pay-landingpage"
              aria-label="Repository name to try"
            />
            <small class="settings-hint"
              >Displayed name: <strong class="rule-sample">{{ sampleResult }}</strong></small
            >
          </label>
        </section>

        <section class="rules-section" aria-label="Branch rules">
          <h4>Branch rules</h4>
          <p class="settings-hint">
            Define the branch name displayed on the cards (when the Branch attribute is shown),
            built from the repository's current branch. Search queries are regular expressions,
            applied in order, each on the result of the previous one; the replacement is a text or
            an image. The branch is otherwise shown as it is.
          </p>
          <p v-if="branchRules.length === 0" class="settings-hint">No branch rules.</p>
          <ul class="rule-list">
            <li v-for="(rule, index) in branchRules" :key="index" class="rule branch-rule">
              <input
                v-model="rule.search"
                type="text"
                class="rule-search"
                :class="{ 'rule-search--invalid': !isValidRegex(rule.search) }"
                placeholder="Search query (regex)"
                spellcheck="false"
                :aria-label="`Branch rule ${index + 1} search query`"
              />
              <span aria-hidden="true">→</span>
              <select v-model="rule.type" :aria-label="`Branch rule ${index + 1} replacement type`">
                <option value="text">Text</option>
                <option value="image">Local Image</option>
                <option value="remote-image">Remote Image</option>
              </select>
              <input
                v-model="rule.value"
                type="text"
                class="rule-value"
                :placeholder="valuePlaceholders[rule.type]"
                spellcheck="false"
                :aria-label="`Branch rule ${index + 1} replacement`"
              />
              <template v-if="rule.type !== 'text'">
                <button v-if="rule.type === 'image'" type="button" @click="browse(rule)">
                  Browse…
                </button>
                <button
                  v-else
                  type="button"
                  class="rule-image-reload"
                  title="Download the image again"
                  :disabled="!isRemoteImageUrl(rule.value) || reloading.has(rule.value)"
                  @click="reload(rule.value)"
                >
                  {{ reloading.has(rule.value) ? 'Reloading…' : 'Reload' }}
                </button>
                <img
                  v-if="previews[rule.value]"
                  :src="previews[rule.value]!"
                  class="rule-image-preview"
                  alt="Replacement image"
                />
                <span v-else-if="rule.value" class="rule-image-missing" title="Image not readable"
                  >?</span
                >
                <span
                  v-if="rule.type === 'remote-image' && reloadFailures.has(rule.value)"
                  class="rule-image-missing"
                  role="alert"
                  >The download failed.</span
                >
              </template>
              <span class="rule-moves">
                <button
                  type="button"
                  :disabled="index === 0"
                  aria-label="Move up"
                  @click="move(branchRules, index, -1)"
                >
                  ↑
                </button>
                <button
                  type="button"
                  :disabled="index === branchRules.length - 1"
                  aria-label="Move down"
                  @click="move(branchRules, index, 1)"
                >
                  ↓
                </button>
                <button
                  type="button"
                  aria-label="Delete rule"
                  @click="branchRules.splice(index, 1)"
                >
                  Delete
                </button>
              </span>
            </li>
          </ul>
          <button type="button" class="settings-button" @click="addBranchRule">
            Add a branch rule
          </button>
          <label class="settings-field">
            <span>Try a branch name</span>
            <input
              v-model="sampleBranch"
              type="text"
              spellcheck="false"
              placeholder="feature/login-form"
              aria-label="Branch name to try"
            />
            <small class="settings-hint"
              >Displayed branch:
              <strong class="rule-sample">{{ sampleBranchResult }}</strong></small
            >
          </label>
        </section>
      </div>

      <div v-show="shows('tags')" class="settings-tab">
        <RegexHelp />

        <section class="rules-section" aria-label="Tags rules">
          <h4>Tags rules</h4>
          <p class="settings-hint">
            Give tags to the repositories whose name, org or path matches a search query (a regular
            expression), tested on the target you choose. A rule gives all its tags, separated by
            commas; every matching rule applies.
          </p>
          <p v-if="tagRules.length === 0" class="settings-hint">No tag rules.</p>
          <ul class="rule-list">
            <li v-for="(rule, index) in tagRules" :key="index" class="rule tag-rule">
              <select
                v-model="rule.target"
                class="rule-target"
                :aria-label="`Tag rule ${index + 1} target`"
                title="What the query is tested on"
              >
                <option v-for="target in tagRuleTargets" :key="target" :value="target">
                  {{ tagRuleTargetLabels[target] }}
                </option>
              </select>
              <input
                v-model="rule.search"
                type="text"
                class="rule-search"
                :class="{ 'rule-search--invalid': !isValidRegex(rule.search) }"
                placeholder="Search query (regex)"
                spellcheck="false"
                :aria-label="`Tag rule ${index + 1} search query`"
              />
              <span aria-hidden="true">→</span>
              <input
                v-model="rule.tags"
                type="text"
                class="rule-value"
                placeholder="Tags, separated by commas"
                spellcheck="false"
                :aria-label="`Tag rule ${index + 1} tags`"
              />
              <span v-for="tag in splitTags(rule.tags)" :key="tag" class="tag-color">
                <span class="tag-color-chip" :style="tagCss(tag, tagStyleDrafts)">{{ tag }}</span>
                <button
                  type="button"
                  class="tag-style-button"
                  :aria-label="`Style of the tag ${tag}`"
                  :title="`Style of the tag ${tag}`"
                  @click="styledTag = tag"
                >
                  <BrushIcon />
                </button>
              </span>
              <span class="rule-moves">
                <button
                  type="button"
                  :disabled="index === 0"
                  aria-label="Move up"
                  @click="move(tagRules, index, -1)"
                >
                  ↑
                </button>
                <button
                  type="button"
                  :disabled="index === tagRules.length - 1"
                  aria-label="Move down"
                  @click="move(tagRules, index, 1)"
                >
                  ↓
                </button>
                <button type="button" aria-label="Delete rule" @click="tagRules.splice(index, 1)">
                  Delete
                </button>
              </span>
            </li>
          </ul>
          <button
            type="button"
            class="settings-button"
            @click="tagRules.push({ search: '', tags: '', target: 'name' })"
          >
            Add a tag rule
          </button>

          <div class="tag-tester" aria-label="Tag rules tester">
            <h5>Try the tag rules</h5>
            <p class="settings-hint">
              Choose a target and type a value: the tags the rules with that target give it are
              shown.
            </p>
            <div class="rule">
              <select v-model="testTarget" aria-label="Tester target">
                <option v-for="target in tagRuleTargets" :key="target" :value="target">
                  {{ tagRuleTargetLabels[target] }}
                </option>
              </select>
              <input
                v-model="testValue"
                type="text"
                class="rule-value"
                placeholder="Value to test, for example example/shop-web"
                spellcheck="false"
                aria-label="Value to test"
              />
            </div>
            <p class="settings-hint" aria-label="Tester result">
              Tags:
              <template v-if="testTags.length === 0"><strong>none</strong></template>
              <span
                v-for="tag in testTags"
                v-else
                :key="tag"
                class="tag-color-chip"
                :style="tagCss(tag, tagStyleDrafts)"
                >{{ tag }}</span
              >
            </p>
          </div>
        </section>
      </div>

      <TagStyleDialog
        v-if="styledTag !== null"
        :tag="styledTag"
        :styles="tagStyleDrafts"
        @update="setTagStyle(styledTag, $event)"
        @close="styledTag = null"
      />

      <AutoSaveStatus :status="autoSave.status.value" :message="autoSave.message.value" />
      <p v-if="loadError" class="settings-message settings-message--error" role="alert">
        {{ loadError }}
      </p>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'

import { useAutoSave } from '../../settings/use-auto-save'
import { tagCss, type TagStyle } from '../../../../shared/tag-styles'
import BrushIcon from '../icons/BrushIcon.vue'
import AutoSaveStatus from './AutoSaveStatus.vue'
import RegexHelp from './RegexHelp.vue'
import TagStyleDialog from './TagStyleDialog.vue'
import type { IpcApi } from '../../../../shared/ipc-contract'
import {
  applyNamingRules,
  isRemoteImageUrl,
  splitTags,
  validateRepoRules,
  tagRuleTargetLabels,
  tagRuleTargets,
  tagsForValue,
  type TagRuleTarget,
  type NamingRule,
  type RepoRules
} from '../../../../shared/repo-rules'

/** A tag rule as edited: its tags are the text typed. */
interface TagRuleDraft {
  search: string
  tags: string
  target: TagRuleTarget
}

/** The main-process API, absent outside the desktop app. */
const api: IpcApi | undefined = (window as { api?: IpcApi }).api

/** What the replacement field of each type asks for. */
const valuePlaceholders: Record<NamingRule['type'], string> = {
  text: 'Replacement text',
  image: 'Image path',
  'remote-image': 'Image address (https://…)'
}

/** The pause after typing an image address before it is downloaded (ms). */
const REMOTE_DELAY_MS = 600

const namingRules = ref<NamingRule[]>([])
const branchRules = ref<NamingRule[]>([])
const tagRules = ref<TagRuleDraft[]>([])
const tagStyleDrafts = ref<Record<string, TagStyle>>({})
/** The tag whose style dialog is open. */
const styledTag = ref<string | null>(null)
const testTarget = ref<TagRuleTarget>('name')
const testValue = ref('')
const sampleName = ref('')
const sampleBranch = ref('')
/** The data URL of each image path of the rules, `null` when it can't be read. */
const previews = reactive<Record<string, string | null>>({})
const loadError = ref('')

/** Every tag the tag rules give, in order, without duplicates. */
const allTags = computed(() => [...new Set(tagRules.value.flatMap((rule) => splitTags(rule.tags)))])

/** The tags the tag rules (as edited) give the tester's value. */
const testTags = computed(() =>
  testValue.value === ''
    ? []
    : tagsForValue(
        tagRules.value.map((rule) => ({ ...rule, tags: splitTags(rule.tags) })),
        testTarget.value,
        testValue.value
      )
)

/** The repository name displayed in the repositories page that the rules give the sample name. */
const sampleResult = computed(() => {
  if (sampleName.value.trim() === '') return '—'
  const parts = applyNamingRules(sampleName.value.trim(), namingRules.value)
  return parts.map((part) => (part.type === 'text' ? part.text : '⟨image⟩')).join(' ') || '—'
})

/** The branch name displayed on the cards that the branch rules give the sample branch. */
const sampleBranchResult = computed(() => {
  if (sampleBranch.value.trim() === '') return '—'
  const parts = applyNamingRules(sampleBranch.value.trim(), branchRules.value, { words: false })
  return parts.map((part) => (part.type === 'text' ? part.text : '⟨image⟩')).join(' ') || '—'
})

/**
 * Tells whether a search query is a valid regular expression.
 *
 * @param search - the query.
 */
function isValidRegex(search: string): boolean {
  try {
    new RegExp(search, 'i')
    return true
  } catch {
    return false
  }
}

/**
 * Moves a rule one place.
 *
 * @param list - the rules.
 * @param index - the rule's place.
 * @param offset - -1 for up, 1 for down.
 */
function move<T>(list: T[], index: number, offset: -1 | 1): void {
  const [rule] = list.splice(index, 1)
  list.splice(index + offset, 0, rule!)
}

/**
 * Gives a tag the chosen style; an empty one brings back the default.
 *
 * @param tag - the tag.
 * @param style - what is chosen.
 */
function setTagStyle(tag: string, style: TagStyle): void {
  const others = Object.entries(tagStyleDrafts.value).filter(([name]) => name !== tag)
  tagStyleDrafts.value = Object.fromEntries(
    Object.keys(style).length > 0 ? [...others, [tag, style]] : others
  )
}

/** Adds an empty naming rule. */
function addNamingRule(): void {
  namingRules.value.push({ search: '', type: 'text', value: '' })
}

/** Adds an empty branch rule. */
function addBranchRule(): void {
  branchRules.value.push({ search: '', type: 'text', value: '' })
}

/**
 * Reads an image rule's file or address, to show it.
 *
 * @param path - the image's path or address.
 * @param remote - whether it is an address.
 */
async function loadPreview(path: string, remote: boolean): Promise<void> {
  if (!api || path.trim() === '' || path in previews) return
  previews[path] = null
  try {
    previews[path] = await api.loadImage(path, remote)
  } catch {
    previews[path] = null
  }
}

/** Every image rule's type and value. */
const imageRules = (): Array<[boolean, string]> =>
  [...namingRules.value, ...branchRules.value]
    .filter((rule) => rule.type !== 'text')
    .map((rule) => [rule.type === 'remote-image', rule.value])

let remoteTimer: ReturnType<typeof setTimeout> | undefined

/**
 * Shows the images of the rules: local files at once, addresses once their typing pauses, so that
 * a partial address isn't asked for.
 */
function showImages(): void {
  clearTimeout(remoteTimer)
  const load = (remote: boolean): void => {
    for (const [isRemote, value] of imageRules()) {
      if (isRemote !== remote) continue
      delete previews[value]
      void loadPreview(value, remote)
    }
  }
  load(false)
  remoteTimer = setTimeout(() => load(true), REMOTE_DELAY_MS)
}

// An image path or address typed or chosen shows its image.
watch(() => JSON.stringify(imageRules()), showImages, { flush: 'post' })

onBeforeUnmount(() => clearTimeout(remoteTimer))

/** The addresses being downloaded again, and those whose last reload failed. */
const reloading = reactive(new Set<string>())
const reloadFailures = reactive(new Set<string>())

/**
 * Downloads a remote image again; the one shown stays when it fails.
 *
 * @param url - the image's address.
 */
async function reload(url: string): Promise<void> {
  reloading.add(url)
  reloadFailures.delete(url)
  try {
    const image = await api?.reloadImage(url)
    if (image) previews[url] = image
    else reloadFailures.add(url)
  } catch {
    reloadFailures.add(url)
  } finally {
    reloading.delete(url)
  }
}

/**
 * Opens the file dialog and sets the rule's image.
 *
 * @param rule - the naming rule.
 */
async function browse(rule: NamingRule): Promise<void> {
  const path = await api?.pickImage()
  if (path) rule.value = path
}

/** The rules as the page edits them, in the shape the app saves. */
function currentRules(): RepoRules {
  return {
    namingRules: namingRules.value.map((rule) => ({ ...rule })),
    branchRules: branchRules.value.map((rule) => ({ ...rule })),
    tagRules: tagRules.value.map((rule) => ({
      search: rule.search,
      tags: splitTags(rule.tags),
      target: rule.target
    })),
    // Only the tags the rules still give keep their style. Plain copies, to cross the IPC boundary.
    tagStyles: Object.fromEntries(
      Object.entries(tagStyleDrafts.value)
        .filter(([tag]) => allTags.value.includes(tag))
        .map(([tag, style]) => [tag, { ...style }])
    )
  }
}

const autoSave = useAutoSave({
  source: currentRules,
  validate: validateRepoRules,
  save: async (rules) => api?.saveRepoRules(rules) ?? { success: true }
})

const props = defineProps<{
  /** The part shown: the other stays mounted, hidden. Absent: both. */
  section?: 'renaming-rules' | 'tags'
}>()

/**
 * Tells whether a part is shown.
 *
 * @param part - the part.
 */
function shows(part: 'renaming-rules' | 'tags'): boolean {
  return props.section === undefined || props.section === part
}

onMounted(async () => {
  if (!api) return
  try {
    const rules = await api.getRepoRules()
    namingRules.value = rules.namingRules
    branchRules.value = rules.branchRules
    tagStyleDrafts.value = rules.tagStyles
    tagRules.value = rules.tagRules.map((rule) => ({
      search: rule.search,
      tags: rule.tags.join(', '),
      target: rule.target
    }))
  } catch {
    loadError.value = 'The rules couldn’t be read.'
  }
  autoSave.markSaved()
})
</script>

<style src="./settings-form.css"></style>
<style scoped>
.rules-section {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px;
  border: 1px solid var(--color-border);
  border-radius: 8px;
  background: var(--color-surface);
}

.rules-section h4 {
  margin: 0;
}

.rule-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.rule {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.rule input,
.rule select {
  padding: 5px 8px;
  border: 1px solid var(--color-border);
  border-radius: 5px;
  background: var(--color-background);
  color: var(--color-text);
}

.rules-section .settings-hint code {
  font-family: ui-monospace, monospace;
}

.tag-tester h5 {
  margin: 8px 0 0;
}

.tag-color {
  display: flex;
  align-items: center;
  gap: 6px;
}

.tag-color-chip {
  padding: 1px 10px;
  border-radius: 999px;
  font-size: 0.85em;
}

.rule .tag-style-button {
  display: flex;
  padding: 4px 6px;
}

.rule-target {
  padding: 5px 8px;
}

.rule-search {
  flex: 1 1 200px;
  font-family: ui-monospace, monospace;
}

.rule-search--invalid {
  border-color: var(--color-danger);
}

.rule-value {
  flex: 1 1 200px;
}

.rule button {
  padding: 3px 10px;
  border: 1px solid var(--color-border);
  border-radius: 5px;
  background: var(--color-surface-raised);
  color: var(--color-text);
  cursor: pointer;
}

.rule button:disabled {
  opacity: 0.5;
  cursor: default;
}

.rule-moves {
  display: flex;
  gap: 4px;
}

.rule-image-preview {
  height: 24px;
  width: auto;
}

.rule-image-missing {
  color: var(--color-warning);
}
</style>
