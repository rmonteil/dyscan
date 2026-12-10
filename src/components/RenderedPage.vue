<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import BusyOverlay from '@/components/BusyOverlay.vue'
import { paragraphText, textBoxOf, type Box, type PageLayout } from '@/ocr/layout'
import type { PageInsertion, RenderedPage } from '@/render/renderPage'
import { cachedPage, rememberPage, renderTurn } from '@/render/renderQueue'
import type { ReadingSettings } from '@/render/settings'

const props = defineProps<{
  image: Blob
  layout: PageLayout
  revision: number
  settings: ReadingSettings
  pageNumber: number
  /** A change to the page is being saved: show the loader right away. */
  pending?: boolean
}>()
const emit = defineEmits<{ edit: [paragraphIndex: number] }>()

const { t } = useI18n()
const url = ref<string | null>(null)
const overflowing = ref(0)
const failed = ref(false)
/** True while the page is being drawn again, so the reader sees that something is happening. */
const busy = ref(false)
const height = ref(props.layout.height)
const insertions = ref<PageInsertion[]>([])
let generation = 0
/** Whether the page is on screen (or nearly), so it is drawn before the others. */
let inView = true

/** Pixels across the page image shown on screen: sharp on a phone or a laptop, quick to make. */
const DISPLAY_WIDTH = 1800

function show(result: RenderedPage): void {
  if (url.value) URL.revokeObjectURL(url.value)
  url.value = URL.createObjectURL(result.image)
  overflowing.value = result.overflowing
  height.value = result.height
  insertions.value = result.insertions
}

async function draw(): Promise<void> {
  const current = ++generation
  failed.value = false
  const key = JSON.stringify([props.revision, props.layout.width, props.settings])
  const ready = cachedPage(props.image, key)
  if (ready) {
    show(ready)
    busy.value = false
    return
  }
  busy.value = true
  // Pages are drawn one at a time, those on screen first.
  const done = await renderTurn(() => inView)
  try {
    if (current !== generation) return
    // Let the browser show the loader before the heavy drawing starts.
    await new Promise((resolve) => requestAnimationFrame(resolve))
    if (current !== generation) return
    const { renderPage } = await import('@/render/renderPage')
    const result = await renderPage(props.image, props.layout, props.settings, {
      maxWidth: DISPLAY_WIDTH,
    })
    rememberPage(props.image, key, result)
    if (current !== generation) return
    show(result)
  } catch {
    if (current === generation) failed.value = true
  } finally {
    done()
    if (current === generation) busy.value = false
  }
}

watch(
  () => [props.image, props.layout, props.revision, { ...props.settings }],
  () => void draw(),
  { immediate: true, deep: true },
)

const root = useTemplateRef<HTMLElement>('root')
let observer: IntersectionObserver | undefined
onMounted(() => {
  if (!root.value || !('IntersectionObserver' in window)) return
  observer = new IntersectionObserver(
    (entries) => {
      inView = entries.some((entry) => entry.isIntersecting)
    },
    { rootMargin: '50% 0px' },
  )
  observer.observe(root.value)
})

onBeforeUnmount(() => {
  observer?.disconnect()
  generation++
  if (url.value) URL.revokeObjectURL(url.value)
})

const percent = (value: number, total: number) => `${String((value / total) * 100)}%`
/** Rows of the original image below a row, once the page has grown. */
const shifted = (y: number) =>
  insertions.value.reduce(
    (total, insertion) => (insertion.y <= y ? total + insertion.height : total),
    y,
  )
const area = (box: Box) => ({
  left: percent(box.x0, props.layout.width),
  top: percent(shifted(box.y0), height.value),
  width: percent(box.x1 - box.x0, props.layout.width),
  height: percent(box.y1 - box.y0, height.value),
})
</script>

<template>
  <div ref="root" class="rendered-page">
    <div class="frame" :style="{ aspectRatio: `${String(layout.width)} / ${String(height)}` }">
      <img
        v-if="url"
        :src="url"
        :alt="t('document.renderedAlt', { number: pageNumber })"
        data-testid="rendered-page"
      />
      <p v-else-if="failed" class="message">{{ t('document.renderError') }}</p>
      <p v-else class="message">{{ t('document.rendering') }}</p>
      <BusyOverlay v-if="(busy || pending) && url" :label="t('document.updating')" />
      <button
        v-for="(paragraph, index) in layout.paragraphs"
        :key="index"
        type="button"
        class="hotspot no-print"
        :class="{ ignored: paragraph.ignored }"
        :style="area(textBoxOf(paragraph))"
        :aria-label="
          t(paragraph.ignored ? 'document.ignoredParagraph' : 'document.editParagraph', {
            text: paragraphText(paragraph).slice(0, 40),
          })
        "
        @click="emit('edit', index)"
      ></button>
    </div>
    <p v-if="overflowing > 0" class="warning no-print">
      {{ t('document.overflow', overflowing) }}
    </p>
  </div>
</template>

<style scoped>
.frame {
  position: relative;
  width: 100%;
  background: #fff;
  box-shadow: 0 1px 4px rgb(0 0 0 / 15%);
}

.frame img {
  display: block;
  width: 100%;
  height: 100%;
}

.message {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  margin: 0;
  color: #555;
}

.hotspot {
  position: absolute;
  padding: 0;
  border: 0;
  background: transparent;
  cursor: pointer;
}

.hotspot:hover,
.hotspot:focus-visible {
  background: rgb(255 201 60 / 22%);
  outline: 3px solid #6d28d9;
  outline-offset: 2px;
  border-radius: 4px;
}

.hotspot.ignored {
  outline: 2px dashed rgb(109 40 217 / 55%);
  outline-offset: 2px;
  border-radius: 4px;
}

.warning {
  font-size: 0.9rem;
  opacity: 0.85;
}
</style>
