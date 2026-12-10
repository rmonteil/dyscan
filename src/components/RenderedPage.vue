<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { paragraphText, textBoxOf, type Box, type PageLayout } from '@/ocr/layout'
import type { PageInsertion } from '@/render/renderPage'
import type { ReadingSettings } from '@/render/settings'

const props = defineProps<{
  image: Blob
  layout: PageLayout
  revision: number
  settings: ReadingSettings
  pageNumber: number
}>()
const emit = defineEmits<{ edit: [paragraphIndex: number] }>()

const { t } = useI18n()
const url = ref<string | null>(null)
const overflowing = ref(0)
const failed = ref(false)
const height = ref(props.layout.height)
const insertions = ref<PageInsertion[]>([])
let generation = 0

async function draw(): Promise<void> {
  const current = ++generation
  failed.value = false
  try {
    const { renderPage } = await import('@/render/renderPage')
    const result = await renderPage(props.image, props.layout, props.settings)
    if (current !== generation) return
    if (url.value) URL.revokeObjectURL(url.value)
    url.value = URL.createObjectURL(result.image)
    overflowing.value = result.overflowing
    height.value = result.height
    insertions.value = result.insertions
  } catch {
    if (current === generation) failed.value = true
  }
}

watch(
  () => [props.image, props.layout, props.revision, { ...props.settings }],
  () => void draw(),
  { immediate: true, deep: true },
)

onBeforeUnmount(() => {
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
  <div class="rendered-page">
    <div class="frame" :style="{ aspectRatio: `${String(layout.width)} / ${String(height)}` }">
      <img
        v-if="url"
        :src="url"
        :alt="t('document.renderedAlt', { number: pageNumber })"
        data-testid="rendered-page"
      />
      <p v-else-if="failed" class="message">{{ t('document.renderError') }}</p>
      <p v-else class="message">{{ t('document.rendering') }}</p>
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
