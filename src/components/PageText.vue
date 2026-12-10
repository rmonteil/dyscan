<script setup lang="ts">
import { computed } from 'vue'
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
}>()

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
  <div class="page-text" :class="{ stripes }">
    <template v-for="block in blocks" :key="block.key">
      <component :is="block.isHeading ? 'h2' : 'p'"
        ><span
          v-for="(segment, index) in block.segments"
          :key="index"
          :style="toneStyle(segment)"
          >{{ segment.text }}</span
        ></component
      >
    </template>
  </div>
</template>

<style scoped>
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
