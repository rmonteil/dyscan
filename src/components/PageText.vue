<script setup lang="ts">
import { computed } from 'vue'
import { isRewritten, paragraphText, type PageLayout } from '@/ocr/layout'

const props = defineProps<{ layout: PageLayout }>()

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
  <div class="page-text">
    <template v-for="block in blocks" :key="block.key">
      <h2 v-if="block.isHeading">{{ block.text }}</h2>
      <p v-else>{{ block.text }}</p>
    </template>
  </div>
</template>

<style scoped>
.page-text h2 {
  font-size: 1.3rem;
  line-height: 1.4;
}

.page-text p {
  font-size: 1.1rem;
  line-height: 1.8;
}
</style>
