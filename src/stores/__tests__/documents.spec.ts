import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import type { PageLayout } from '@/ocr/layout'
import type { BatchPage } from '@/stores/batch'
import {
  setTextExtractors,
  titleFromLayout,
  useDocumentsStore,
  type TextExtractors,
} from '@/stores/documents'

function layout(text: string, source: PageLayout['source'] = 'tesseract'): PageLayout {
  const box = { x0: 0, y0: 0, x1: 100, y1: 20 }
  return {
    source,
    width: 100,
    height: 200,
    paragraphs: [{ box, lines: [{ text, box, lineHeight: 20, confidence: 90, words: [] }] }],
  }
}

function batchPage(origin: BatchPage['origin']): BatchPage {
  return {
    id: crypto.randomUUID(),
    image: new Blob(['x']),
    width: 100,
    height: 200,
    previewUrl: 'blob:batch',
    origin,
  }
}

let extractors: TextExtractors

beforeEach(() => {
  setActivePinia(createPinia())
  extractors = {
    pdfText: vi.fn((_file: Blob, pageNumber: number) =>
      Promise.resolve(pageNumber === 1 ? layout('From the PDF', 'pdf-text') : null),
    ),
    ocr: vi.fn((_image, _size, onProgress: (progress: number) => void) => {
      onProgress(0.5)
      return Promise.resolve(layout('Recognised text'))
    }),
    createObjectUrl: () => 'blob:doc',
  }
  setTextExtractors(extractors)
})

describe('documents store', () => {
  it('uses the PDF text layer when there is one and OCR otherwise', async () => {
    const store = useDocumentsStore()
    const pdf = new Blob(['%PDF'])
    const id = store.createFromBatch(
      [
        batchPage({ kind: 'pdf', fileName: 'a.pdf', sourceId: 's1', pageNumber: 1 }),
        batchPage({ kind: 'pdf', fileName: 'a.pdf', sourceId: 's1', pageNumber: 2 }),
        batchPage({ kind: 'image', fileName: 'b.jpg' }),
      ],
      new Map([['s1', pdf]]),
    )
    await store.processDocument(id)

    const document = store.getDocument(id)
    expect(document?.pages.map((page) => page.layout?.source)).toEqual([
      'pdf-text',
      'tesseract',
      'tesseract',
    ])
    expect(document?.pages.every((page) => page.status === 'done' && page.progress === 1)).toBe(
      true,
    )
    expect(document?.title).toBe('From the PDF')
    expect(extractors.ocr).toHaveBeenCalledTimes(2)
  })

  it('marks a page as failed and carries on', async () => {
    const store = useDocumentsStore()
    setTextExtractors({ ...extractors, ocr: vi.fn().mockRejectedValueOnce(new Error('boom')) })
    const id = store.createFromBatch([batchPage({ kind: 'image', fileName: 'a.jpg' })], new Map())
    await store.processDocument(id)
    expect(store.getDocument(id)?.pages[0]?.status).toBe('error')
  })
})

describe('titleFromLayout', () => {
  it('shortens long text at a word boundary', () => {
    const title = titleFromLayout(
      layout('A very long first paragraph that goes on and on well beyond sixty characters'),
    )
    expect(title).toBe('A very long first paragraph that goes on and on well beyond…')
  })

  it('returns null without text', () => {
    expect(titleFromLayout(null)).toBeNull()
  })
})
