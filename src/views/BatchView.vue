<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import AddPagesButtons from '@/components/AddPagesButtons.vue'
import CropDialog from '@/components/CropDialog.vue'
import type { CropRect } from '@/lib/image'
import { useBatchStore } from '@/stores/batch'
import { useDocumentsStore } from '@/stores/documents'

const { t } = useI18n()
const router = useRouter()
const batch = useBatchStore()
const documents = useDocumentsStore()
const isDragging = ref(false)
const croppingId = ref<string | null>(null)
const cropping = computed(() => {
  const index = batch.pages.findIndex((page) => page.id === croppingId.value)
  const page = batch.pages[index]
  return page ? { url: page.previewUrl, number: index + 1 } : null
})

function applyCrop(rect: CropRect): void {
  const id = croppingId.value
  croppingId.value = null
  if (id) void batch.cropPage(id, rect)
}

onMounted(() => {
  // Download the OCR model while the user arranges the pages.
  void import('@/ocr/tesseract').then(({ warmUpOcr }) => {
    warmUpOcr()
  })
})

async function convert(): Promise<void> {
  const id = await documents.createFromBatch(batch.pages, batch.sources)
  batch.clear()
  await router.push({ name: 'document', params: { id } })
}

function onDrop(event: DragEvent): void {
  isDragging.value = false
  const files = event.dataTransfer?.files
  if (files && files.length > 0) void batch.addFiles([...files])
}
</script>

<template>
  <section
    class="batch"
    :class="{ dragging: isDragging }"
    @dragover.prevent="isDragging = true"
    @dragleave="isDragging = false"
    @drop.prevent="onDrop"
  >
    <h1>{{ t('batch.title') }}</h1>

    <p v-if="batch.isImporting" class="status" role="status">{{ t('batch.importing') }}</p>
    <p v-else class="status" role="status">
      {{ t('batch.pageCount', batch.pages.length) }}
    </p>

    <div v-if="batch.errors.length > 0" class="errors" role="alert">
      <ul>
        <li v-for="error in batch.errors" :key="error.fileName">
          {{ t(`batch.errors.${error.reason}`, { name: error.fileName }) }}
        </li>
      </ul>
      <button type="button" class="button" @click="batch.dismissErrors()">
        {{ t('batch.dismiss') }}
      </button>
    </div>

    <ol class="pages" data-testid="pages">
      <li v-for="(page, index) in batch.pages" :key="page.id" class="page">
        <img
          :src="page.previewUrl"
          :alt="t('batch.pageAlt', { number: index + 1, name: page.origin.fileName })"
          :width="page.width"
          :height="page.height"
          loading="lazy"
        />
        <span class="number" aria-hidden="true">{{ index + 1 }}</span>
        <div class="actions">
          <button
            type="button"
            :disabled="index === 0"
            :aria-label="t('batch.moveBefore', { number: index + 1 })"
            @click="batch.movePage(page.id, -1)"
          >
            ←
          </button>
          <button
            type="button"
            :aria-label="t('batch.rotate', { number: index + 1 })"
            @click="batch.rotatePage(page.id)"
          >
            ↻
          </button>
          <button
            type="button"
            :aria-label="t('batch.crop', { number: index + 1 })"
            @click="croppingId = page.id"
          >
            ⛶
          </button>
          <button
            type="button"
            :aria-label="t('batch.remove', { number: index + 1 })"
            @click="batch.removePage(page.id)"
          >
            ✕
          </button>
          <button
            type="button"
            :disabled="index === batch.pages.length - 1"
            :aria-label="t('batch.moveAfter', { number: index + 1 })"
            @click="batch.movePage(page.id, 1)"
          >
            →
          </button>
        </div>
      </li>
    </ol>

    <AddPagesButtons compact @files="batch.addFiles" />

    <CropDialog
      :image-url="cropping?.url ?? null"
      :page-number="cropping?.number ?? 0"
      @apply="applyCrop"
      @close="croppingId = null"
    />

    <div class="footer">
      <button
        type="button"
        class="button primary"
        :disabled="batch.isEmpty || batch.isImporting"
        @click="convert"
      >
        {{ t('batch.convert') }}
      </button>
      <button v-if="!batch.isEmpty" type="button" class="button link" @click="batch.clear()">
        {{ t('batch.clear') }}
      </button>
    </div>
  </section>
</template>

<style scoped>
.batch.dragging {
  outline: 3px dashed var(--color-accent);
  outline-offset: 0.5rem;
}

.status {
  margin-top: 0;
}

.errors {
  padding: 0.75rem 1rem;
  border-radius: 0.5rem;
  background: color-mix(in srgb, #c0392b 15%, transparent);
}

.pages {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(9rem, 1fr));
  gap: 1rem;
  padding: 0;
  margin: 1rem 0;
  list-style: none;
}

.page {
  position: relative;
  display: grid;
  gap: 0.5rem;
}

.page img {
  width: 100%;
  height: auto;
  aspect-ratio: 1 / 1.414;
  object-fit: contain;
  background: color-mix(in srgb, var(--color-text) 8%, transparent);
  border-radius: 0.5rem;
}

.number {
  position: absolute;
  top: 0.4rem;
  left: 0.4rem;
  min-width: 1.6rem;
  padding: 0 0.4rem;
  border-radius: 1rem;
  background: var(--color-accent);
  color: var(--color-bg);
  font-weight: 700;
  text-align: center;
}

.actions {
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  gap: 0.25rem;
}

.actions button {
  min-height: 44px;
  font-size: 1.1rem;
  border: 1px solid color-mix(in srgb, var(--color-text) 25%, transparent);
  border-radius: 0.4rem;
  background: transparent;
  color: inherit;
}

.actions button:disabled {
  opacity: 0.3;
}

.footer {
  display: grid;
  gap: 0.5rem;
  margin-top: 1.5rem;
}

.hint {
  margin: 0;
  font-size: 0.9rem;
  opacity: 0.8;
}
</style>
