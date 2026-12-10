import { defineStore } from 'pinia'
import { computed, reactive, ref, shallowReactive, toRaw } from 'vue'
import { db, type StoredDocument, type StoredPage } from '@/db'
import { layoutText, type Box, type PageLayout } from '@/ocr/layout'
import type { OcrResult } from '@/ocr/tesseract'
import type { BatchPage, PageOrigin } from './batch'

export type PageStatus = 'pending' | 'processing' | 'done' | 'error'

export interface DocumentPage {
  id: string
  image: Blob
  width: number
  height: number
  previewUrl: string
  origin: PageOrigin
  status: PageStatus
  /** Recognition progress of this page, 0 to 1. */
  progress: number
  layout: PageLayout | null
  /** Increases whenever the text of the page is corrected, so its image is redrawn. */
  revision: number
}

export interface DyscanDocument {
  id: string
  title: string
  createdAt: number
  pages: DocumentPage[]
  /** Original PDF files, by source id, for their text layer. */
  sources: Map<string, Blob>
}

export type DocumentSummary = Omit<StoredDocument, 'searchText'> & { searchText: string }

export interface TextExtractors {
  /** Text layer of a PDF page, or null for a scanned page. */
  pdfText: (file: Blob, pageNumber: number) => Promise<PageLayout | null>
  ocr: (
    image: Blob,
    size: { width: number; height: number },
    onProgress: (progress: number) => void,
  ) => Promise<OcrResult>
  createObjectUrl: (blob: Blob) => string
  revokeObjectUrl: (url: string) => void
}

const browserExtractors: TextExtractors = {
  pdfText: async (file, pageNumber) =>
    (await import('@/ocr/pdfText')).extractPdfTextLayout(file, pageNumber),
  ocr: async (image, size, onProgress) =>
    (await import('@/ocr/tesseract')).recognizeWithTesseract(image, size, onProgress),
  createObjectUrl: (blob) => URL.createObjectURL(blob),
  revokeObjectUrl: (url) => {
    URL.revokeObjectURL(url)
  },
}

let extractors: TextExtractors = browserExtractors

/** Replaces text extraction (tests only). */
export function setTextExtractors(next: TextExtractors): void {
  extractors = next
}

const TITLE_LENGTH = 60

/** A short title from the first words of the document. */
export function titleFromLayout(layout: PageLayout | null): string | null {
  const text = layout?.paragraphs[0]?.lines
    .map((line) => line.text)
    .join(' ')
    .trim()
  if (!text) return null
  if (text.length <= TITLE_LENGTH) return text
  const cut = text.slice(0, TITLE_LENGTH)
  const lastSpace = cut.lastIndexOf(' ')
  return `${(lastSpace > 20 ? cut.slice(0, lastSpace) : cut).trimEnd()}…`
}

/** Text used to search a document: its title and the text of every page, in lower case. */
export function searchTextOf(document: DyscanDocument): string {
  const pages = document.pages.map((page) => (page.layout ? layoutText(page.layout) : ''))
  return [document.title, ...pages].join('\n').toLowerCase()
}

function toStoredPage(document: DyscanDocument, page: DocumentPage, position: number): StoredPage {
  const raw = toRaw(page)
  return {
    id: raw.id,
    documentId: document.id,
    position,
    image: raw.image,
    width: raw.width,
    height: raw.height,
    origin: structuredClone(toRaw(raw.origin)),
    // A page interrupted while being read is read again next time.
    status: raw.status === 'processing' ? 'pending' : raw.status,
    layout: raw.layout ? structuredClone(toRaw(raw.layout)) : null,
    revision: raw.revision,
  }
}

export const useDocumentsStore = defineStore('documents', () => {
  /** Documents opened in this session, with their pages. */
  const opened = shallowReactive(new Map<string, DyscanDocument>())
  /** Every saved document, newest first, without pages. */
  const summaries = ref<DocumentSummary[]>([])
  const summariesLoaded = ref(false)
  const running = new Set<string>()

  const sortedSummaries = computed(() =>
    [...summaries.value].sort((a, b) => b.updatedAt - a.updatedAt),
  )

  async function loadSummaries(): Promise<void> {
    summaries.value = await db().documents.toArray()
    summariesLoaded.value = true
  }

  function summaryOf(document: DyscanDocument): StoredDocument {
    return {
      id: document.id,
      title: document.title,
      createdAt: document.createdAt,
      updatedAt: Date.now(),
      pageCount: document.pages.length,
      searchText: searchTextOf(document),
    }
  }

  async function saveSummary(document: DyscanDocument): Promise<void> {
    const summary = summaryOf(document)
    await db().documents.put(summary)
    const index = summaries.value.findIndex((item) => item.id === summary.id)
    if (index === -1) summaries.value.push(summary)
    else summaries.value[index] = summary
  }

  async function savePage(document: DyscanDocument, page: DocumentPage): Promise<void> {
    await db().pages.put(toStoredPage(document, page, document.pages.indexOf(page)))
  }

  function getDocument(id: string): DyscanDocument | undefined {
    return opened.get(id)
  }

  /** Returns a document, reading it from the device if needed. */
  async function loadDocument(id: string): Promise<DyscanDocument | undefined> {
    const existing = opened.get(id)
    if (existing) return existing
    const stored = await db().documents.get(id)
    if (!stored) return undefined
    const [pages, sources] = await Promise.all([
      db().pages.where('documentId').equals(id).sortBy('position'),
      db().sources.where('documentId').equals(id).toArray(),
    ])
    const document: DyscanDocument = {
      id,
      title: stored.title,
      createdAt: stored.createdAt,
      sources: new Map(sources.map((source) => [source.id, source.file])),
      pages: pages.map((page) => ({
        id: page.id,
        image: page.image,
        width: page.width,
        height: page.height,
        previewUrl: extractors.createObjectUrl(page.image),
        origin: page.origin,
        status: page.status,
        progress: page.status === 'pending' ? 0 : 1,
        layout: page.layout,
        revision: page.revision,
      })),
    }
    opened.set(id, reactive(document))
    return opened.get(id)
  }

  /** Creates and saves a document from the pages of a batch; the batch can then be cleared. */
  async function createFromBatch(
    pages: readonly BatchPage[],
    sources: ReadonlyMap<string, Blob>,
  ): Promise<string> {
    const id = crypto.randomUUID()
    const document: DyscanDocument = {
      id,
      title: '',
      createdAt: Date.now(),
      sources: new Map(sources),
      pages: pages.map((page) => ({
        id: crypto.randomUUID(),
        image: page.image,
        width: page.width,
        height: page.height,
        previewUrl: extractors.createObjectUrl(page.image),
        origin: page.origin,
        status: 'pending',
        progress: 0,
        layout: null,
        revision: 0,
      })),
    }
    await db().transaction('rw', db().documents, db().pages, db().sources, async () => {
      await db().pages.bulkPut(
        document.pages.map((page, index) => toStoredPage(document, page, index)),
      )
      await db().sources.bulkPut(
        [...document.sources].map(([sourceId, file]) => ({ id: sourceId, documentId: id, file })),
      )
      await saveSummary(document)
    })
    opened.set(id, reactive(document))
    return id
  }

  async function extractPage(document: DyscanDocument, page: DocumentPage): Promise<PageLayout> {
    if (page.origin.kind === 'pdf') {
      const source = document.sources.get(page.origin.sourceId)
      const layout = source ? await extractors.pdfText(source, page.origin.pageNumber) : null
      if (layout) return layout
    }
    const { layout, turned } = await extractors.ocr(page.image, page, (progress) => {
      page.progress = progress
    })
    if (turned) {
      // The page was photographed sideways: keep it the right way up.
      extractors.revokeObjectUrl(page.previewUrl)
      Object.assign(page, {
        image: turned.blob,
        width: turned.width,
        height: turned.height,
        previewUrl: extractors.createObjectUrl(turned.blob),
      })
    }
    return layout
  }

  /** Reads the text of every pending page, one page at a time, saving each page when done. */
  async function processDocument(id: string): Promise<void> {
    if (running.has(id)) return
    const document = await loadDocument(id)
    if (!document) return
    running.add(id)
    try {
      for (const page of document.pages) {
        if (page.status !== 'pending') continue
        page.status = 'processing'
        try {
          page.layout = await extractPage(document, page)
          page.progress = 1
          page.status = 'done'
          if (!document.title) document.title = titleFromLayout(page.layout) ?? ''
        } catch {
          // Without a network the OCR files may be missing: wait to be online again.
          if (!navigator.onLine) {
            page.status = 'pending'
            page.progress = 0
            waitForNetwork(id)
            return
          }
          page.status = 'error'
        }
        await savePage(document, page)
        await saveSummary(document)
      }
    } finally {
      running.delete(id)
    }
  }

  function waitForNetwork(id: string): void {
    window.addEventListener('online', () => void processDocument(id), { once: true })
  }

  /** Reads a page that failed again. */
  async function retryPage(documentId: string, pageId: string): Promise<void> {
    const document = getDocument(documentId)
    const page = document?.pages.find((candidate) => candidate.id === pageId)
    if (!document || page?.status !== 'error') return
    page.status = 'pending'
    page.progress = 0
    await savePage(document, page)
    await processDocument(documentId)
  }

  /** Replaces the text of a paragraph with the user's correction. */
  async function correctParagraph(
    documentId: string,
    pageId: string,
    paragraphIndex: number,
    text: string,
  ): Promise<void> {
    const document = getDocument(documentId)
    const page = document?.pages.find((candidate) => candidate.id === pageId)
    const paragraph = page?.layout?.paragraphs[paragraphIndex]
    if (!document || !page || !paragraph) return
    paragraph.correctedText = text.trim()
    page.revision++
    await savePage(document, page)
    await saveSummary(document)
  }

  /**
   * Changes where a paragraph's text is written (null puts it back where it was found), or
   * whether it is rewritten at all.
   */
  async function adjustParagraph(
    documentId: string,
    pageId: string,
    paragraphIndex: number,
    change: { textBox?: Box | null; ignored?: boolean },
  ): Promise<void> {
    const document = getDocument(documentId)
    const page = document?.pages.find((candidate) => candidate.id === pageId)
    const paragraph = page?.layout?.paragraphs[paragraphIndex]
    if (!document || !page || !paragraph) return
    if (change.textBox === null) delete paragraph.textBox
    else if (change.textBox) paragraph.textBox = { ...change.textBox }
    if (change.ignored === false) delete paragraph.ignored
    else if (change.ignored) paragraph.ignored = true
    page.revision++
    await savePage(document, page)
    await saveSummary(document)
  }

  async function renameDocument(id: string, title: string): Promise<void> {
    const document = await loadDocument(id)
    const trimmed = title.trim()
    if (!document || !trimmed) return
    document.title = trimmed
    await saveSummary(document)
  }

  async function deleteDocument(id: string): Promise<void> {
    await db().transaction('rw', db().documents, db().pages, db().sources, async () => {
      await db().documents.delete(id)
      await db().pages.where('documentId').equals(id).delete()
      await db().sources.where('documentId').equals(id).delete()
    })
    const document = opened.get(id)
    if (document) for (const page of document.pages) URL.revokeObjectURL(page.previewUrl)
    opened.delete(id)
    summaries.value = summaries.value.filter((summary) => summary.id !== id)
  }

  /** Documents whose title or text contains every word of the query. */
  function search(query: string): DocumentSummary[] {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean)
    if (words.length === 0) return sortedSummaries.value
    return sortedSummaries.value.filter((summary) =>
      words.every((word) => summary.searchText.includes(word)),
    )
  }

  /** Image of a document's first page, for the history list. */
  async function firstPageImage(id: string): Promise<Blob | undefined> {
    const page = await db().pages.where({ documentId: id, position: 0 }).first()
    return page?.image
  }

  return {
    summaries: sortedSummaries,
    summariesLoaded,
    loadSummaries,
    getDocument,
    loadDocument,
    createFromBatch,
    processDocument,
    retryPage,
    correctParagraph,
    adjustParagraph,
    renameDocument,
    deleteDocument,
    search,
    firstPageImage,
  }
})
