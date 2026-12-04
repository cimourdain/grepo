<!--
  The modal dialog styling a tag: its background, text and border colors and its border size, with
  the tag as it will show. Every change is emitted at once (`update`, with the parts chosen so far;
  the others stay default), and Reset emits an empty style. Done or Escape emits `close`.

  Usage:
    <TagStyleDialog tag="web" :styles="styles" @update="save" @close="open = null" />
-->
<template>
  <dialog
    ref="dialog"
    class="tag-style-dialog"
    :aria-label="`Style of the tag ${tag}`"
    @cancel.prevent="emit('close')"
  >
    <h4>Style of the tag {{ tag }}</h4>
    <div class="tag-style-preview">
      <span class="tag-style-chip" :style="tagCss(tag, styles)">{{ tag }}</span>
    </div>
    <label v-for="field in colorFields" :key="field.part" class="tag-style-field">
      <span>{{ field.label }}</span>
      <input
        type="color"
        :value="resolved[field.part].toLowerCase()"
        :aria-label="field.label"
        @input="set(field.part, ($event.target as HTMLInputElement).value.toUpperCase())"
      />
    </label>
    <label class="tag-style-field">
      <span>Border size (px)</span>
      <input
        type="number"
        min="0"
        :max="TAG_BORDER_MAX_WIDTH"
        step="1"
        :value="resolved.borderWidth"
        aria-label="Border size"
        @input="setWidth($event.target as HTMLInputElement)"
      />
    </label>
    <p class="settings-hint">
      What you don’t choose stays automatic: the background comes from the tag’s name, and the text
      is made readable on it. The border color shows once the border size is above 0.
    </p>
    <div class="tag-style-actions">
      <button
        type="button"
        class="settings-button tag-style-reset"
        :disabled="!customized"
        @click="emit('update', {})"
      >
        Reset
      </button>
      <button type="button" class="settings-button settings-button--primary" @click="emit('close')">
        Done
      </button>
    </div>
  </dialog>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'

import {
  resolveTagStyle,
  TAG_BORDER_MAX_WIDTH,
  tagCss,
  type TagStyle
} from '../../../../shared/tag-styles'

const props = defineProps<{
  tag: string
  /** The styles chosen, by tag. */
  styles: Readonly<Record<string, TagStyle>>
}>()

const emit = defineEmits<{
  update: [style: TagStyle]
  close: []
}>()

const colorFields = [
  { part: 'background', label: 'Background color' },
  { part: 'text', label: 'Text color' },
  { part: 'borderColor', label: 'Border color' }
] as const

const dialog = ref<HTMLDialogElement | null>(null)
const resolved = computed(() => resolveTagStyle(props.tag, props.styles))
const own = computed<TagStyle>(() =>
  Object.hasOwn(props.styles, props.tag) ? props.styles[props.tag]! : {}
)
const customized = computed(() => Object.keys(own.value).length > 0)

onMounted(() => dialog.value?.showModal())

/**
 * Chooses one part of the style.
 *
 * @param part - the part.
 * @param value - its value.
 */
function set<Part extends keyof TagStyle>(part: Part, value: TagStyle[Part]): void {
  emit('update', { ...own.value, [part]: value })
}

/**
 * Takes the border size typed; none or 0 is no border.
 *
 * @param input - the field.
 */
function setWidth(input: HTMLInputElement): void {
  const width = Math.min(Math.max(Math.round(Number(input.value) || 0), 0), TAG_BORDER_MAX_WIDTH)
  const style = { ...own.value }
  if (width > 0) style.borderWidth = width
  else delete style.borderWidth
  emit('update', style)
}
</script>

<style src="./settings-form.css"></style>
<style scoped>
.tag-style-dialog {
  width: min(360px, 90vw);
  padding: 16px;
  border: 1px solid var(--color-border);
  border-radius: 10px;
  background: var(--color-surface);
  color: var(--color-text);
  box-shadow: 0 8px 24px var(--color-shadow);
}

/* The flex layout only while open: it would otherwise show a closed dialog. */
.tag-style-dialog[open] {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.tag-style-dialog h4 {
  margin: 0;
}

.tag-style-preview {
  display: flex;
  justify-content: center;
  padding: 16px;
  border: 1px solid var(--color-border);
  border-radius: 8px;
  background: var(--color-background);
}

.tag-style-chip {
  padding: 1px 10px;
  border-radius: 999px;
}

.tag-style-field {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.tag-style-field input[type='color'] {
  width: 48px;
  height: 28px;
  padding: 0;
  border: 1px solid var(--color-border);
  border-radius: 4px;
  background: none;
  cursor: pointer;
}

.tag-style-field input[type='number'] {
  width: 64px;
  padding: 4px 8px;
  border: 1px solid var(--color-border);
  border-radius: 5px;
  background: var(--color-background);
  color: var(--color-text);
}

.tag-style-actions {
  display: flex;
  justify-content: space-between;
}
</style>
