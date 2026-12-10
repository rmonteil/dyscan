<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import PageText from '@/components/PageText.vue'
import { useDocumentsStore } from '@/stores/documents'

const props = defineProps<{ id: string }>()

const { t } = useI18n()
const store = useDocumentsStore()
const document = computed(() => store.getDocument(props.id))

const doneCount = computed(
  () =>
    document.value?.pages.filter((page) => page.status === 'done' || page.status === 'error')
      .length ?? 0,
)
const isProcessing = computed(
  () =>
    document.value?.pages.some((page) => page.status !== 'done' && page.status !== 'error') ??
    false,
)
const overallProgress = computed(() => {
  const pages = document.value?.pages ?? []
  if (pages.length === 0) return 0
  return pages.reduce((total, page) => total + page.progress, 0) / pages.length
})

onMounted(() => {
  if (document.value) void store.processDocument(props.id)
})
</script>

<template>
  <section v-if="document" class="document">
    <h1>{{ document.title || t('document.untitled') }}</h1>

    <div v-if="isProcessing" class="progress" role="status">
      <p>{{ t('document.reading', { done: doneCount, total: document.pages.length }) }}</p>
      <progress :value="overallProgress" max="1" :aria-label="t('document.progress')"></progress>
    </div>

    <article
      v-for="(page, index) in document.pages"
      :key="page.id"
      class="page"
      :aria-label="t('document.pageLabel', { number: index + 1 })"
      data-testid="document-page"
    >
      <p class="page-number">{{ t('document.pageLabel', { number: index + 1 }) }}</p>
      <PageText v-if="page.layout" :layout="page.layout" />
      <p v-else-if="page.status === 'error'" class="error">{{ t('document.pageError') }}</p>
      <p v-else class="pending">{{ t('document.pagePending') }}</p>
      <p v-if="page.layout && page.layout.paragraphs.length === 0" class="pending">
        {{ t('document.noText') }}
      </p>
    </article>
  </section>

  <section v-else>
    <h1>{{ t('document.notFound') }}</h1>
    <RouterLink to="/">{{ t('notFound.backHome') }}</RouterLink>
  </section>
</template>

<style scoped>
.progress progress {
  width: 100%;
  height: 0.75rem;
}

.page {
  margin: 1.5rem 0;
  padding: 1rem 1.25rem;
  border-radius: 0.75rem;
  background: color-mix(in srgb, var(--color-text) 5%, transparent);
}

.page-number {
  margin: 0;
  font-size: 0.85rem;
  font-weight: 600;
  opacity: 0.7;
}

.pending,
.error {
  opacity: 0.8;
}
</style>
