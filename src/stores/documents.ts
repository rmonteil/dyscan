import { defineStore } from 'pinia'
import { ref } from 'vue'
import type { PageLayout } from '@/ocr/layout'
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
}

export interface DyscanDocument {
  id: string
  title: string
  createdAt: number
  pages: DocumentPage[]
  /** Original PDF files, by source id, for their text layer. */
  sources: Map<string, Blob>
}

export interface TextExtractors {
  /** Text layer of a PDF page, or null for a scanned page. */
  pdfText: (file: Blob, pageNumber: number) => Promise<PageLayout | null>
  ocr: (
    image: Blob,
    size: { width: number; height: number },
    onProgress: (progress: number) => void,
  ) => Promise<PageLayout>
  createObjectUrl: (blob: Blob) => string
}

const browserExtractors: TextExtractors = {
  pdfText: async (file, pageNumber) =>
    (await import('@/ocr/pdfText')).extractPdfTextLayout(file, pageNumber),
  ocr: async (image, size, onProgress) =>
    (await import('@/ocr/tesseract')).recognizeWithTesseract(image, size, onProgress),
  createObjectUrl: (blob) => URL.createObjectURL(blob),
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

export const useDocumentsStore = defineStore('documents', () => {
  const documents = ref<DyscanDocument[]>([])

  function getDocument(id: string): DyscanDocument | undefined {
    return documents.value.find((document) => document.id === id)
  }

  /** Creates a document from the pages of a batch; the batch can then be cleared. */
  function createFromBatch(
    pages: readonly BatchPage[],
    sources: ReadonlyMap<string, Blob>,
  ): string {
    const id = crypto.randomUUID()
    documents.value.unshift({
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
      })),
    })
    return id
  }

  async function extractPage(document: DyscanDocument, page: DocumentPage): Promise<PageLayout> {
    if (page.origin.kind === 'pdf') {
      const source = document.sources.get(page.origin.sourceId)
      const layout = source ? await extractors.pdfText(source, page.origin.pageNumber) : null
      if (layout) return layout
    }
    return extractors.ocr(page.image, page, (progress) => {
      page.progress = progress
    })
  }

  /** Reads the text of every pending page, one page at a time. */
  async function processDocument(id: string): Promise<void> {
    const document = getDocument(id)
    if (!document) return
    for (const page of document.pages) {
      if (page.status !== 'pending') continue
      page.status = 'processing'
      try {
        page.layout = await extractPage(document, page)
        page.progress = 1
        page.status = 'done'
        if (!document.title) document.title = titleFromLayout(page.layout) ?? ''
      } catch {
        page.status = 'error'
      }
    }
  }

  return { documents, getDocument, createFromBatch, processDocument }
})
