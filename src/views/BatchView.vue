<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import AddPagesButtons from '@/components/AddPagesButtons.vue'
import AppIcon from '@/components/AppIcon.vue'
import AreaDialog from '@/components/AreaDialog.vue'
import BusyOverlay from '@/components/BusyOverlay.vue'
import StraightenDialog from '@/components/StraightenDialog.vue'
import type { Quad } from '@/lib/geometry'
import { FULL_CROP, findSheet, type CropRect } from '@/lib/image'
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

const straighteningId = ref<string | null>(null)
const detectedSheet = ref<Quad | null>(null)
/** Page whose sheet is being looked for, before the corners dialog opens. */
const finding = ref<string | null>(null)
const straightening = computed(() => {
  const index = batch.pages.findIndex((page) => page.id === straighteningId.value)
  const page = batch.pages[index]
  return page ? { url: page.previewUrl, number: index + 1 } : null
})

/** Opens the corners dialog, with the corners on the sheet found in the photo, if any. */
async function startStraightening(id: string): Promise<void> {
  const page = batch.pages.find((candidate) => candidate.id === id)
  if (!page) return
  finding.value = id
  detectedSheet.value = await findSheet(page.image).catch(() => null)
  finding.value = null
  straighteningId.value = id
}

function applyStraighten(quad: Quad): void {
  const id = straighteningId.value
  straighteningId.value = null
  if (id) void batch.straightenPage(id, quad)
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
        <BusyOverlay
          v-if="batch.busyIds.has(page.id) || finding === page.id"
          :label="t('batch.working')"
        />
        <div class="actions">
          <button
            type="button"
            :disabled="index === 0"
            :aria-label="t('batch.moveBefore', { number: index + 1 })"
            @click="batch.movePage(page.id, -1)"
          >
            <AppIcon name="left" />
          </button>
          <button
            type="button"
            :aria-label="t('batch.rotate', { number: index + 1 })"
            @click="batch.rotatePage(page.id)"
          >
            <AppIcon name="rotate" />
          </button>
          <button
            type="button"
            :aria-label="t('batch.crop', { number: index + 1 })"
            @click="croppingId = page.id"
          >
            <AppIcon name="crop" />
          </button>
          <button
            type="button"
            :aria-label="t('batch.straighten', { number: index + 1 })"
            @click="startStraightening(page.id)"
          >
            <AppIcon name="straighten" />
          </button>
          <button
            type="button"
            :aria-label="t('batch.remove', { number: index + 1 })"
            @click="batch.removePage(page.id)"
          >
            <AppIcon name="close" />
          </button>
          <button
            type="button"
            :disabled="index === batch.pages.length - 1"
            :aria-label="t('batch.moveAfter', { number: index + 1 })"
            @click="batch.movePage(page.id, 1)"
          >
            <AppIcon name="right" />
          </button>
        </div>
      </li>
    </ol>

    <AddPagesButtons compact @files="batch.addFiles" />

    <AreaDialog
      :image-url="cropping?.url ?? null"
      :initial="FULL_CROP"
      :title="t('crop.title', { number: cropping?.number ?? 0 })"
      :hint="t('crop.hint')"
      :apply-label="t('crop.apply')"
      @apply="applyCrop"
      @close="croppingId = null"
    />

    <StraightenDialog
      :image-url="straightening?.url ?? null"
      :detected="detectedSheet"
      :title="t('straighten.title', { number: straightening?.number ?? 0 })"
      @apply="applyStraighten"
      @close="straighteningId = null"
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
  grid-template-columns: repeat(auto-fill, minmax(9.5rem, 1fr));
  gap: 1.25rem;
  padding: 0;
  margin: 1rem 0;
  list-style: none;
}

.page {
  position: relative;
  display: grid;
  gap: 0.5rem;
  padding: 0.5rem;
  border-radius: var(--radius);
  background: var(--color-surface);
  box-shadow: var(--shadow-soft);
}

.page img {
  width: 100%;
  height: auto;
  aspect-ratio: 1 / 1.414;
  object-fit: contain;
  background: #fff;
  border: 1px solid var(--color-line);
  border-radius: 0.75rem;
}

.number {
  position: absolute;
  top: -0.6rem;
  left: -0.6rem;
  display: grid;
  place-items: center;
  width: 2rem;
  height: 2rem;
  border: 3px solid var(--color-bg);
  border-radius: 50%;
  background: var(--color-second);
  color: light-dark(#fff, var(--night));
  font-weight: 700;
}

.actions {
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  gap: 0.2rem;
}

.actions button {
  display: grid;
  place-items: center;
  min-height: 40px;
  padding: 0;
  border: 0;
  border-radius: 0.75rem;
  background: light-dark(#f6efe2, #3a3456);
  color: var(--color-text);
  cursor: pointer;
}

.actions button svg {
  width: 1.25rem;
  height: 1.25rem;
}

.actions button:hover:not(:disabled) {
  background: light-dark(#ffe3b8, #4a4270);
}

.actions button:disabled {
  opacity: 0.3;
  cursor: not-allowed;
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
