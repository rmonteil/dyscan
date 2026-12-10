<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import AppIcon from '@/components/AppIcon.vue'
import { isRewritten, paragraphText, type PageLayout } from '@/ocr/layout'
import {
  colorSegments,
  TONES_ON_DARK,
  TONES_ON_LIGHT,
  type Segment,
  type TextColoring,
} from '@/render/coloring'

const props = defineProps<{
  layout: PageLayout
  stripes?: boolean
  coloring?: TextColoring
  /** The page background is dark: decoding colours are lighter. */
  dark?: boolean
  /** Offer a button to hear each paragraph on its own. */
  listenable?: boolean
}>()
const emit = defineEmits<{ listen: [element: Element] }>()
const { t } = useI18n()

function listen(event: MouseEvent): void {
  const block = (event.currentTarget as HTMLElement).closest('.block')
  const text = block?.querySelector('p, h2')
  if (text) emit('listen', text)
}

const tones = computed(() => (props.dark ? TONES_ON_DARK : TONES_ON_LIGHT))
const toneStyle = (segment: Segment) =>
  segment.tone === null ? undefined : { color: tones.value[segment.tone] }

/** Paragraphs noticeably larger than the body text are shown as headings. */
const blocks = computed(() => {
  const heights = props.layout.paragraphs
    .flatMap((paragraph) => paragraph.lines.map((line) => line.lineHeight))
    .sort((a, b) => a - b)
  const median = heights[Math.floor(heights.length / 2)] ?? 0
  return props.layout.paragraphs.flatMap((paragraph, index) => {
    if (!isRewritten(paragraph)) return []
    const height = Math.max(...paragraph.lines.map((line) => line.lineHeight))
    return [
      {
        key: index,
        isHeading: median > 0 && height > median * 1.3,
        text: paragraphText(paragraph),
        segments: colorSegments(paragraphText(paragraph), props.coloring ?? 'none'),
      },
    ]
  })
})
</script>

<template>
  <div class="page-text" :class="{ stripes, listenable }">
    <div v-for="block in blocks" :key="block.key" class="block">
      <component :is="block.isHeading ? 'h2' : 'p'"
        ><span
          v-for="(segment, index) in block.segments"
          :key="index"
          :style="toneStyle(segment)"
          >{{ segment.text }}</span
        ></component
      >
      <button
        v-if="listenable"
        type="button"
        class="listen no-print"
        :aria-label="t('document.listenParagraph', { text: block.text.slice(0, 40) })"
        @click="listen"
      >
        <AppIcon name="speaker" />
      </button>
    </div>
  </div>
</template>

<style scoped>
/* The listen button sits in the margin beside its paragraph, out of the flow of the text. */
.block {
  position: relative;
}

.listen {
  position: absolute;
  inset-inline-end: -1rem;
  top: 0;
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: transparent;
  color: inherit;
  font-size: 1rem;
  opacity: 0.55;
  cursor: pointer;
}

.listen:hover,
.listen:focus-visible {
  opacity: 1;
  background: rgb(127 127 127 / 18%);
}

.listen :deep(svg) {
  width: 1.3rem;
  height: 1.3rem;
}

.listenable .block {
  padding-inline-end: 2rem;
}
.page-text h2 {
  font-size: 1.3em;
  line-height: 1.4;
}

/* Size and line height come from the reading settings set on the container. */
.page-text p {
  font-size: 1em;
}

/* Every other line tinted, in two colours, so the eye does not skip a line. */
.stripes p,
.stripes h2 {
  background-image: repeating-linear-gradient(
    to bottom,
    rgb(255 200 60 / 30%) 0 1lh,
    rgb(90 160 255 / 22%) 1lh 2lh
  );
}
</style>
