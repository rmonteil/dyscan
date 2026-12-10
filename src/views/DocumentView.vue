<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import AppIcon from '@/components/AppIcon.vue'
import AreaDialog from '@/components/AreaDialog.vue'
import EditableTitle from '@/components/EditableTitle.vue'
import PageText from '@/components/PageText.vue'
import ReadingRuler from '@/components/ReadingRuler.vue'
import ParagraphEditor from '@/components/ParagraphEditor.vue'
import RenderedPage from '@/components/RenderedPage.vue'
import SettingsPanel from '@/components/SettingsPanel.vue'
import { canShareFiles, download, shareOrDownload } from '@/export/share'
import { paragraphText, textBoxOf } from '@/ocr/layout'
import type { CropRect } from '@/lib/image'
import { canSpeak, readAloud, type ReadAloud } from '@/lib/speech'
import { storedChoice } from '@/lib/storedRef'
import { FONT_FAMILIES } from '@/render/settings'
import { useDocumentsStore } from '@/stores/documents'
import { useSettingsStore } from '@/stores/settings'

const props = defineProps<{ id: string }>()

type ViewMode = 'image' | 'reading'

const { t, locale } = useI18n()
const router = useRouter()
const store = useDocumentsStore()
const settingsStore = useSettingsStore()
const document = computed(() => store.getDocument(props.id))
const loaded = ref(false)
const exporting = ref<{ done: number; total: number } | null>(null)
const exportError = ref(false)
const canShare = canShareFiles()
const online = ref(navigator.onLine)
const updateOnline = () => {
  online.value = navigator.onLine
}
window.addEventListener('online', updateOnline)
window.addEventListener('offline', updateOnline)
onBeforeUnmount(() => {
  window.removeEventListener('online', updateOnline)
  window.removeEventListener('offline', updateOnline)
})
const mode = ref<ViewMode>('image')
const showSettings = ref(false)
const showRuler = ref(false)
const settingsButton = useTemplateRef<HTMLButtonElement>('settingsButton')
/**
 * The settings open as a sheet over the bottom of the screen. When no page shows above it yet
 * (the reader is at the top of the document), the first page is brought up, so every change
 * can be seen while it is made.
 */
watch(showSettings, async (open) => {
  if (!open) return
  await nextTick()
  const first = window.document.querySelector('[data-testid="document-page"]')
  if (!first) return
  const top = first.getBoundingClientRect().top
  if (top < window.innerHeight * 0.25) return
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  window.scrollBy({ top: top - 8, behavior: reduceMotion ? 'auto' : 'smooth' })
})

function closeSettings(): void {
  showSettings.value = false
  settingsButton.value?.focus()
}
/**
 * How wide the page is drawn, relative to the screen. On a phone a whole A4 page leaves body text
 * about 8 px high, so readers can make it larger and scroll sideways.
 */
const ZOOM_LEVELS = [1, 1.5, 2, 3] as const
const zoom = storedChoice('dyscan.pageZoom', ZOOM_LEVELS, 1)
const speechAvailable = canSpeak()
const speaking = ref<ReadAloud | null>(null)

/** Reads the document aloud from the reading view, the word being read highlighted. */
function toggleSpeech(): void {
  if (speaking.value) {
    speaking.value.stop()
    return
  }
  mode.value = 'reading'
  // Wait for the reading view to be shown before measuring it.
  requestAnimationFrame(() => {
    const blocks = [...window.document.querySelectorAll('.page-text :is(p, h2)')]
    speaking.value = readAloud(blocks, {
      language: locale.value,
      rate: settingsStore.settings.speechRate,
      onEnd: () => {
        speaking.value = null
      },
    })
  })
}
/** Reads one paragraph of the reading view, for a reader who wants to hear just that part. */
function listenTo(element: Element): void {
  speaking.value?.stop()
  speaking.value = readAloud([element], {
    language: locale.value,
    rate: settingsStore.settings.speechRate,
    onEnd: () => {
      speaking.value = null
    },
  })
}
onBeforeUnmount(() => {
  speaking.value?.stop()
})
const editing = ref<{ pageId: string; paragraphIndex: number } | null>(null)

const finished = (status: string) => status === 'done' || status === 'error'
const doneCount = computed(
  () => document.value?.pages.filter((page) => finished(page.status)).length ?? 0,
)
const isProcessing = computed(
  () => document.value?.pages.some((page) => !finished(page.status)) ?? false,
)
const overallProgress = computed(() => {
  const pages = document.value?.pages ?? []
  if (pages.length === 0) return 0
  return pages.reduce((total, page) => total + page.progress, 0) / pages.length
})

type ParagraphRef = { pageId: string; paragraphIndex: number }
const placing = ref<ParagraphRef | null>(null)

function findParagraph(target: ParagraphRef | null) {
  if (!target) return null
  const page = document.value?.pages.find((candidate) => candidate.id === target.pageId)
  const paragraph = page?.layout?.paragraphs[target.paragraphIndex]
  return page?.layout && paragraph ? { page, layout: page.layout, paragraph } : null
}

const editingParagraph = computed(() => findParagraph(editing.value)?.paragraph ?? null)
const editingText = computed(() =>
  editingParagraph.value ? paragraphText(editingParagraph.value) : null,
)

/** The page and current text area of the paragraph being moved, as fractions of the page. */
const placingArea = computed(() => {
  const found = findParagraph(placing.value)
  if (!found) return null
  const box = textBoxOf(found.paragraph)
  const { width, height } = found.layout
  return {
    url: found.page.previewUrl,
    rect: {
      x: box.x0 / width,
      y: box.y0 / height,
      width: (box.x1 - box.x0) / width,
      height: (box.y1 - box.y0) / height,
    },
  }
})

/** Pages with a change being saved, shown with a loader until they are drawn again. */
const pendingPages = ref(new Set<string>())

function whilePending(pageId: string, work: Promise<unknown>): void {
  pendingPages.value.add(pageId)
  void work.finally(() => pendingPages.value.delete(pageId))
}

function startPlacing(): void {
  placing.value = editing.value
  editing.value = null
}

function applyPlace(rect: CropRect): void {
  const target = placing.value
  const found = findParagraph(target)
  placing.value = null
  if (!target || !found) return
  const { width, height } = found.layout
  whilePending(
    target.pageId,
    store.adjustParagraph(props.id, target.pageId, target.paragraphIndex, {
      textBox: {
        x0: Math.round(rect.x * width),
        y0: Math.round(rect.y * height),
        x1: Math.round((rect.x + rect.width) * width),
        y1: Math.round((rect.y + rect.height) * height),
      },
    }),
  )
}

function adjustEditing(change: { textBox?: null; ignored?: boolean }): void {
  const target = editing.value
  editing.value = null
  if (target) {
    whilePending(
      target.pageId,
      store.adjustParagraph(props.id, target.pageId, target.paragraphIndex, change),
    )
  }
}

const readingStyle = computed(() => {
  const s = settingsStore.settings
  return {
    fontFamily: FONT_FAMILIES[s.font],
    fontSize: `${String(s.readingSize)}rem`,
    letterSpacing: `${String(s.letterSpacing)}em`,
    wordSpacing: `${String(s.wordSpacing)}em`,
    lineHeight: String(s.lineSpacing + 0.3),
  }
})

function saveCorrection(text: string): void {
  if (editing.value) {
    whilePending(
      editing.value.pageId,
      store.correctParagraph(props.id, editing.value.pageId, editing.value.paragraphIndex, text),
    )
  }
  editing.value = null
}

async function remove(): Promise<void> {
  if (!window.confirm(t('document.deleteConfirm'))) return
  await store.deleteDocument(props.id)
  await router.push({ name: 'home' })
}

async function exportPdf(share: boolean): Promise<void> {
  const current = document.value
  if (!current || exporting.value) return
  exportError.value = false
  exporting.value = { done: 0, total: current.pages.length }
  try {
    const { exportDocumentPdf } = await import('@/export/exportDocument')
    const title = current.title || t('document.untitled')
    const file = await exportDocumentPdf(current, settingsStore.settings, title, (done, total) => {
      exporting.value = { done, total }
    })
    if (share) await shareOrDownload(file, title)
    else download(file)
  } catch {
    exportError.value = true
  } finally {
    exporting.value = null
  }
}

function print(): void {
  window.print()
}

watch(
  () => props.id,
  async (id) => {
    loaded.value = false
    const found = await store.loadDocument(id)
    loaded.value = true
    if (found) void store.processDocument(id)
  },
  { immediate: true },
)
</script>

<template>
  <section
    v-if="document"
    class="document"
    :class="[`mode-${mode}`, { 'with-sheet': showSettings }]"
  >
    <EditableTitle
      :title="document.title"
      :placeholder="t('document.untitled')"
      @rename="store.renameDocument(props.id, $event)"
    />

    <div class="toolbar no-print">
      <div class="tabs" role="group" :aria-label="t('document.view')">
        <button type="button" class="tab" :aria-pressed="mode === 'image'" @click="mode = 'image'">
          <AppIcon name="image" />
          {{ t('document.onImage') }}
        </button>
        <button
          type="button"
          class="tab"
          :aria-pressed="mode === 'reading'"
          @click="mode = 'reading'"
        >
          <AppIcon name="book" />
          {{ t('document.reading') }}
        </button>
      </div>
      <div class="actions">
        <button
          v-if="speechAvailable"
          type="button"
          class="chip"
          :aria-pressed="speaking !== null"
          @click="toggleSpeech"
        >
          <AppIcon :name="speaking ? 'stop' : 'speaker'" />
          {{ speaking ? t('document.stopListening') : t('document.listen') }}
        </button>
        <button
          type="button"
          class="chip"
          :aria-pressed="showRuler"
          @click="showRuler = !showRuler"
        >
          <AppIcon name="ruler" />
          {{ t('document.ruler') }}
        </button>
        <button
          ref="settingsButton"
          type="button"
          class="chip"
          :aria-expanded="showSettings"
          @click="showSettings = !showSettings"
        >
          <AppIcon name="sliders" />
          {{ t('document.settings') }}
        </button>
        <button
          type="button"
          class="chip"
          :disabled="isProcessing || exporting !== null"
          @click="exportPdf(false)"
        >
          <AppIcon name="download" />
          {{ t('document.downloadPdf') }}
        </button>
        <button
          v-if="canShare"
          type="button"
          class="chip"
          :disabled="isProcessing || exporting !== null"
          @click="exportPdf(true)"
        >
          <AppIcon name="share" />
          {{ t('document.share') }}
        </button>
        <button type="button" class="chip" :disabled="isProcessing" @click="print">
          <AppIcon name="printer" />
          {{ t('document.print') }}
        </button>
      </div>
      <div
        v-show="mode === 'image'"
        class="zoom"
        role="group"
        :aria-label="t('document.zoom')"
        data-testid="zoom"
      >
        <span class="zoom-label" aria-hidden="true">
          <AppIcon name="search" />
          {{ t('document.zoomShort') }}
        </span>
        <button
          v-for="level in ZOOM_LEVELS"
          :key="level"
          type="button"
          class="chip zoom-level"
          :aria-pressed="zoom === level"
          :aria-label="t('document.zoomTo', { percent: level * 100 })"
          @click="zoom = level"
        >
          {{ level * 100 }} %
        </button>
      </div>
    </div>

    <SettingsPanel v-if="showSettings" class="no-print" @close="closeSettings" />
    <ReadingRuler v-if="showRuler" />

    <p v-if="exporting" class="no-print" role="status">
      {{ t('document.exporting', exporting) }}
    </p>
    <p v-if="exportError" class="error no-print" role="alert">{{ t('document.exportError') }}</p>

    <div v-if="isProcessing" class="progress no-print" role="status">
      <p>{{ t('document.readingProgress', { done: doneCount, total: document.pages.length }) }}</p>
      <progress :value="overallProgress" max="1" :aria-label="t('document.progress')"></progress>
    </div>

    <p v-if="isProcessing && !online" class="hint no-print" role="status">
      {{ t('document.offline') }}
    </p>

    <p v-if="mode === 'image' && !isProcessing" class="hint no-print">
      {{ t('document.editHint') }}
    </p>

    <article
      v-for="(page, index) in document.pages"
      :key="page.id"
      class="page"
      :class="`theme-${settingsStore.settings.theme}`"
      :aria-label="t('document.pageLabel', { number: index + 1 })"
      data-testid="document-page"
    >
      <p class="page-number no-print">{{ t('document.pageLabel', { number: index + 1 }) }}</p>
      <template v-if="page.layout">
        <!-- Both views stay mounted, so switching between them is instant. -->
        <div v-show="mode === 'image'" class="zoom-scroll">
          <RenderedPage
            :style="{ width: `${String(zoom * 100)}%` }"
            :image="page.image"
            :layout="page.layout"
            :revision="page.revision"
            :settings="settingsStore.settings"
            :page-number="index + 1"
            :pending="pendingPages.has(page.id)"
            @edit="editing = { pageId: page.id, paragraphIndex: $event }"
          />
        </div>
        <PageText
          v-show="mode === 'reading'"
          :layout="page.layout"
          :stripes="settingsStore.settings.lineStripes"
          :coloring="settingsStore.settings.textColoring"
          :dark="settingsStore.settings.theme === 'dark'"
          :listenable="speechAvailable"
          :style="readingStyle"
          @listen="listenTo"
        />
        <p v-if="page.layout.paragraphs.length === 0" class="pending">
          {{ t('document.noText') }}
        </p>
      </template>
      <div v-else-if="page.status === 'error'" class="error">
        <p>{{ t('document.pageError') }}</p>
        <button type="button" class="button no-print" @click="store.retryPage(props.id, page.id)">
          {{ t('document.retry') }}
        </button>
      </div>
      <p v-else class="pending">{{ t('document.pagePending') }}</p>
    </article>

    <div class="danger-zone no-print">
      <button type="button" class="chip danger" @click="remove">
        <AppIcon name="trash" />
        {{ t('document.delete') }}
      </button>
    </div>

    <ParagraphEditor
      :text="editingText"
      :placed="editingParagraph?.textBox !== undefined"
      :ignored="editingParagraph?.ignored === true"
      @save="saveCorrection"
      @close="editing = null"
      @place="startPlacing"
      @unplace="adjustEditing({ textBox: null })"
      @ignore="adjustEditing({ ignored: $event })"
    />

    <AreaDialog
      :image-url="placingArea?.url ?? null"
      :initial="placingArea?.rect ?? { x: 0, y: 0, width: 1, height: 1 }"
      :title="t('place.title')"
      :hint="t('place.hint')"
      :apply-label="t('place.apply')"
      @apply="applyPlace"
      @close="placing = null"
    />
  </section>

  <p v-else-if="!loaded" role="status">{{ t('document.loading') }}</p>

  <section v-else>
    <h1>{{ t('document.notFound') }}</h1>
    <RouterLink to="/">{{ t('notFound.backHome') }}</RouterLink>
  </section>
</template>

<style scoped>
.toolbar {
  display: grid;
  gap: 0.75rem;
  margin-bottom: 1rem;
}

.tabs {
  display: grid;
  grid-template-columns: 1fr 1fr;
  padding: 0.3rem;
  border-radius: 999px;
  background: var(--color-surface);
  box-shadow: var(--shadow-soft);
}

.tab {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.4rem;
  min-height: 44px;
  border: 0;
  border-radius: 999px;
  background: transparent;
  color: var(--color-text-soft);
  font: inherit;
  font-weight: 700;
  cursor: pointer;
}

.tab[aria-pressed='true'] {
  background: var(--color-second);
  color: light-dark(#fff, var(--night));
}

.tab svg,
.chip svg {
  width: 1.2rem;
  height: 1.2rem;
}

.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}

.chip {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  min-height: 44px;
  padding: 0.35rem 0.9rem;
  border: 2px solid var(--color-line);
  border-radius: 999px;
  background: var(--color-surface);
  color: var(--color-text);
  font: inherit;
  font-size: 0.95rem;
  font-weight: 600;
  cursor: pointer;
}

.chip:hover:not(:disabled) {
  border-color: var(--color-accent);
}

.chip:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.chip.danger {
  color: light-dark(#b42318, #ff9c8f);
}

/* Room below the last page, so it can be scrolled above the settings sheet. */
.with-sheet {
  padding-bottom: min(58dvh, 34rem);
}

.zoom {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.4rem;
}

.zoom-label {
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
  margin-inline-end: 0.25rem;
  font-weight: 700;
  font-size: 0.95rem;
}

.zoom-label svg {
  width: 1.1rem;
  height: 1.1rem;
}

.zoom-level {
  min-width: 44px;
  justify-content: center;
  font-variant-numeric: tabular-nums;
}

.zoom-level[aria-pressed='true'] {
  border-color: var(--color-second);
  background: var(--color-second);
  color: light-dark(#fff, var(--night));
}

/* A zoomed page scrolls sideways inside its own box, so the rest of the screen stays still. */
.zoom-scroll {
  overflow-x: auto;
  overscroll-behavior-x: contain;
  border-radius: 0.75rem;
}

.danger-zone {
  display: flex;
  justify-content: center;
  margin-top: 2.5rem;
  padding-top: 1.25rem;
  border-top: 2px dashed var(--color-line);
}

.progress progress {
  width: 100%;
  height: 0.75rem;
}

.page {
  margin: 1.25rem 0;
}

.mode-image .page :deep(.frame) {
  overflow: hidden;
  border-radius: 0.75rem;
  box-shadow: var(--shadow-soft);
}

.mode-reading .page {
  padding: 1rem 1.25rem;
  border-radius: 0.75rem;
}

/* Dark grey text on tinted paper rather than pure black on white (BDA style guide). */
.mode-reading .theme-cream {
  background: #fdf6e3;
  color: #2b2b2b;
}

.mode-reading .theme-peach {
  background: #edd1b0;
  color: #2b2b2b;
}

.mode-reading .theme-white {
  background: #fffdf7;
  color: #1f1f1f;
}

.mode-reading .theme-dark {
  background: #1f2330;
  color: #ede6d6;
}

.page-number {
  margin: 0 0 0.5rem;
  font-size: 0.85rem;
  font-weight: 600;
  opacity: 0.7;
}

.hint,
.pending,
.error {
  font-size: 0.95rem;
  opacity: 0.8;
}

@media print {
  .document h1 {
    display: none;
  }

  .mode-image .page {
    margin: 0;
    break-after: page;
  }

  .zoom-scroll {
    overflow: visible;
  }

  .zoom-scroll > :deep(.rendered-page) {
    width: 100% !important;
  }

  .mode-image .page :deep(.frame) {
    border-radius: 0;
    box-shadow: none;
  }

  .mode-reading .page {
    break-after: page;
  }
}
</style>
