<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { paragraphText, type PageLayout } from '@/ocr/layout'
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
</script>

<template>
  <div class="rendered-page">
    <div
      class="frame"
      :style="{ aspectRatio: `${String(layout.width)} / ${String(layout.height)}` }"
    >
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
        :style="{
          left: percent(paragraph.box.x0, layout.width),
          top: percent(paragraph.box.y0, layout.height),
          width: percent(paragraph.box.x1 - paragraph.box.x0, layout.width),
          height: percent(paragraph.box.y1 - paragraph.box.y0, layout.height),
        }"
        :aria-label="t('document.editParagraph', { text: paragraphText(paragraph).slice(0, 40) })"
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
  background: rgb(242 184 75 / 20%);
  outline: 2px solid #f2b84b;
}

.warning {
  font-size: 0.9rem;
  opacity: 0.85;
}
</style>
