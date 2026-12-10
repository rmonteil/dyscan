<script setup lang="ts">
import { computed } from 'vue'
import { isRewritten, paragraphText, type PageLayout } from '@/ocr/layout'

const props = defineProps<{ layout: PageLayout; stripes?: boolean }>()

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
      },
    ]
  })
})
</script>

<template>
  <div class="page-text" :class="{ stripes }">
    <template v-for="block in blocks" :key="block.key">
      <h2 v-if="block.isHeading">{{ block.text }}</h2>
      <p v-else>{{ block.text }}</p>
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
