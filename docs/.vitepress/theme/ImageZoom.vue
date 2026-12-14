<!--
  Enlarges the images of the documentation: a click on an image of a page (or of the home page's
  hero) shows it full-screen over a dark overlay, with a button to close it (a click on the
  overlay or Escape closes it too). Rendered once by the theme's layout.
-->
<template>
  <Teleport to="body">
    <div
      v-if="source"
      class="image-zoom"
      role="dialog"
      aria-modal="true"
      aria-label="Enlarged image"
      @click="close"
    >
      <img class="image-zoom-image" :src="source" :alt="alt" @click.stop />
      <button
        type="button"
        class="image-zoom-close"
        aria-label="Close the enlarged image"
        @click.stop="close"
      >
        ×
      </button>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'

/** The enlarged image's address, empty when none is. */
const source = ref('')
const alt = ref('')

/** Enlarges the image a click is on, when it is one of the page's. */
function open(event: MouseEvent): void {
  const target = event.target
  if (!(target instanceof HTMLImageElement)) return
  if (!target.closest('.vp-doc') && !target.matches('.hero-screenshot')) return
  source.value = target.currentSrc || target.src
  alt.value = target.alt
}

/** Closes the enlarged image. */
function close(): void {
  source.value = ''
}

/** Closes it with Escape. */
function onKey(event: KeyboardEvent): void {
  if (event.key === 'Escape') close()
}

onMounted(() => {
  document.addEventListener('click', open)
  document.addEventListener('keydown', onKey)
})
onBeforeUnmount(() => {
  document.removeEventListener('click', open)
  document.removeEventListener('keydown', onKey)
})
</script>
