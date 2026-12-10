<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useDocumentsStore } from '@/stores/documents'
import AppIcon from './AppIcon.vue'

const { t, locale } = useI18n()
const store = useDocumentsStore()
const query = ref('')
const thumbnails = reactive(new Map<string, string>())

const results = computed(() => store.search(query.value))
const dateFormat = computed(() => new Intl.DateTimeFormat(locale.value, { dateStyle: 'medium' }))

async function loadThumbnail(id: string): Promise<void> {
  if (thumbnails.has(id)) return
  thumbnails.set(id, '')
  const image = await store.firstPageImage(id)
  if (image) thumbnails.set(id, URL.createObjectURL(image))
}

watch(
  () => store.summaries.map((summary) => summary.id),
  (ids) => {
    for (const id of ids) void loadThumbnail(id)
  },
  { immediate: true },
)

onMounted(() => {
  void store.loadSummaries()
})

onBeforeUnmount(() => {
  for (const url of thumbnails.values()) if (url) URL.revokeObjectURL(url)
})
</script>

<template>
  <section v-if="store.summaries.length > 0" class="history" aria-labelledby="history-title">
    <h2 id="history-title">{{ t('history.title') }}</h2>
    <div class="search-box">
      <AppIcon name="search" />
      <input
        v-model="query"
        type="search"
        class="search"
        :placeholder="t('history.search')"
        :aria-label="t('history.search')"
      />
    </div>
    <ul class="list" data-testid="history">
      <li v-for="summary in results" :key="summary.id">
        <RouterLink :to="{ name: 'document', params: { id: summary.id } }" class="item">
          <img v-if="thumbnails.get(summary.id)" :src="thumbnails.get(summary.id)" alt="" />
          <span v-else class="placeholder" aria-hidden="true"></span>
          <span class="text">
            <span class="title">{{ summary.title || t('document.untitled') }}</span>
            <span class="meta">
              {{ dateFormat.format(summary.updatedAt) }} ·
              {{ t('history.pages', summary.pageCount) }}
            </span>
          </span>
        </RouterLink>
      </li>
    </ul>
    <p v-if="results.length === 0" role="status">{{ t('history.noResults') }}</p>
  </section>
</template>

<style scoped>
.history {
  margin-top: 2rem;
}

.search-box {
  position: relative;
}

.search-box svg {
  position: absolute;
  top: 50%;
  left: 1rem;
  width: 1.2rem;
  height: 1.2rem;
  color: var(--color-text-soft);
  transform: translateY(-50%);
  pointer-events: none;
}

.search {
  box-sizing: border-box;
  width: 100%;
  min-height: 48px;
  padding: 0.5rem 1rem 0.5rem 2.75rem;
  border: 2px solid var(--color-line);
  border-radius: 999px;
  background: var(--color-surface);
  color: inherit;
  font: inherit;
}

.list {
  display: grid;
  gap: 0.5rem;
  padding: 0;
  margin: 1rem 0 0;
  list-style: none;
}

.item {
  display: flex;
  align-items: center;
  gap: 1rem;
  padding: 0.6rem;
  border: 2px solid transparent;
  border-radius: var(--radius);
  color: inherit;
  text-decoration: none;
  background: var(--color-surface);
  box-shadow: var(--shadow-soft);
  transition: transform 0.15s ease;
}

.item:hover {
  border-color: var(--color-accent);
  transform: rotate(-0.5deg) scale(1.01);
}

.item img,
.placeholder {
  flex: none;
  width: 3rem;
  height: 4.25rem;
  object-fit: cover;
  border-radius: 0.6rem;
  background: light-dark(#f6efe2, #3a3456);
}

.text {
  display: grid;
  min-width: 0;
}

.title {
  overflow: hidden;
  font-weight: 700;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.meta {
  font-size: 0.85rem;
  color: var(--color-text-soft);
}
</style>
