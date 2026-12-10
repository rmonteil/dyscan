import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { DyscanDatabase, setDatabase } from '@/db'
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
    image: new Blob(['x'], { type: 'image/webp' }),
    width: 100,
    height: 200,
    previewUrl: 'blob:batch',
    origin,
  }
}

let extractors: TextExtractors

beforeEach(() => {
  setDatabase(new DyscanDatabase(`test-${crypto.randomUUID()}`))
  setActivePinia(createPinia())
  extractors = {
    pdfText: vi.fn((_file: Blob, pageNumber: number) =>
      Promise.resolve(pageNumber === 1 ? layout('From the PDF', 'pdf-text') : null),
    ),
    ocr: vi.fn((_image, _size, onProgress: (progress: number) => void) => {
      onProgress(0.5)
      return Promise.resolve({ layout: layout('Recognised text') })
    }),
    createObjectUrl: () => 'blob:doc',
    revokeObjectUrl: () => undefined,
  }
  setTextExtractors(extractors)
})

/** A fresh store, as after reloading the app: only the database remains. */
function reload() {
  setActivePinia(createPinia())
  return useDocumentsStore()
}

describe('documents store', () => {
  it('uses the PDF text layer when there is one and OCR otherwise', async () => {
    const store = useDocumentsStore()
    const id = await store.createFromBatch(
      [
        batchPage({ kind: 'pdf', fileName: 'a.pdf', sourceId: 's1', pageNumber: 1 }),
        batchPage({ kind: 'pdf', fileName: 'a.pdf', sourceId: 's1', pageNumber: 2 }),
        batchPage({ kind: 'image', fileName: 'b.jpg' }),
      ],
      new Map([['s1', new Blob(['%PDF'])]]),
    )
    await store.processDocument(id)

    const document = store.getDocument(id)
    expect(document?.pages.map((page) => page.layout?.source)).toEqual([
      'pdf-text',
      'tesseract',
      'tesseract',
    ])
    expect(document?.pages.every((page) => page.status === 'done')).toBe(true)
    expect(document?.title).toBe('From the PDF')
    expect(extractors.ocr).toHaveBeenCalledTimes(2)
  })

  it('reads a failed page again on request', async () => {
    const store = useDocumentsStore()
    setTextExtractors({ ...extractors, ocr: vi.fn().mockRejectedValueOnce(new Error('boom')) })
    const id = await store.createFromBatch(
      [batchPage({ kind: 'image', fileName: 'a.jpg' })],
      new Map(),
    )
    await store.processDocument(id)
    setTextExtractors(extractors)
    const pageId = store.getDocument(id)?.pages[0]?.id ?? ''
    await store.retryPage(id, pageId)
    expect(store.getDocument(id)?.pages[0]?.status).toBe('done')
  })

  it('waits for the network when reading fails offline', async () => {
    const store = useDocumentsStore()
    const onLine = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    setTextExtractors({ ...extractors, ocr: vi.fn().mockRejectedValueOnce(new Error('offline')) })
    const id = await store.createFromBatch(
      [batchPage({ kind: 'image', fileName: 'a.jpg' })],
      new Map(),
    )
    await store.processDocument(id)
    expect(store.getDocument(id)?.pages[0]?.status).toBe('pending')

    onLine.mockReturnValue(true)
    setTextExtractors(extractors)
    window.dispatchEvent(new Event('online'))
    await vi.waitFor(() => {
      expect(store.getDocument(id)?.pages[0]?.status).toBe('done')
    })
    onLine.mockRestore()
  })

  it('keeps a page the right way up when OCR had to turn it', async () => {
    const store = useDocumentsStore()
    const turned = { blob: new Blob(['turned']), width: 200, height: 100 }
    setTextExtractors({
      ...extractors,
      ocr: vi.fn(() => Promise.resolve({ layout: layout('Sideways text'), turned })),
    })
    const id = await store.createFromBatch(
      [batchPage({ kind: 'image', fileName: 'a.jpg' })],
      new Map(),
    )
    await store.processDocument(id)
    const fresh = reload()
    const page = (await fresh.loadDocument(id))?.pages[0]
    expect(page).toMatchObject({ width: 200, height: 100 })
  })

  it('marks a page as failed and carries on', async () => {
    const store = useDocumentsStore()
    setTextExtractors({ ...extractors, ocr: vi.fn().mockRejectedValueOnce(new Error('boom')) })
    const id = await store.createFromBatch(
      [batchPage({ kind: 'image', fileName: 'a.jpg' })],
      new Map(),
    )
    await store.processDocument(id)
    expect(store.getDocument(id)?.pages[0]?.status).toBe('error')
  })

  it('keeps documents, their text and corrections on the device', async () => {
    const store = useDocumentsStore()
    const id = await store.createFromBatch(
      [batchPage({ kind: 'image', fileName: 'a.jpg' })],
      new Map(),
    )
    await store.processDocument(id)
    const pageId = store.getDocument(id)?.pages[0]?.id ?? ''
    await store.correctParagraph(id, pageId, 0, 'Corrected text')

    const fresh = reload()
    await fresh.loadSummaries()
    expect(fresh.summaries.map((summary) => summary.title)).toEqual(['Recognised text'])
    const document = await fresh.loadDocument(id)
    expect(document?.pages[0]?.layout?.paragraphs[0]?.correctedText).toBe('Corrected text')
    expect(document?.pages[0]?.status).toBe('done')
  })

  it('moves, ignores and restores a paragraph, and keeps it after a reload', async () => {
    const store = useDocumentsStore()
    const id = await store.createFromBatch(
      [batchPage({ kind: 'image', fileName: 'a.jpg' })],
      new Map(),
    )
    await store.processDocument(id)
    const page = store.getDocument(id)?.pages[0]
    const pageId = page?.id ?? ''
    const box = { x0: 5, y0: 50, x1: 95, y1: 90 }

    await store.adjustParagraph(id, pageId, 0, { textBox: box, ignored: true })
    expect(page?.revision).toBe(1)
    const fresh = reload()
    const reloaded = (await fresh.loadDocument(id))?.pages[0]?.layout?.paragraphs[0]
    expect(reloaded).toMatchObject({ textBox: box, ignored: true })

    await fresh.adjustParagraph(id, pageId, 0, { textBox: null, ignored: false })
    const restored = fresh.getDocument(id)?.pages[0]?.layout?.paragraphs[0]
    expect(restored?.textBox).toBeUndefined()
    expect(restored?.ignored).toBeUndefined()
  })

  it('reads again a page that was interrupted', async () => {
    const store = useDocumentsStore()
    const id = await store.createFromBatch(
      [batchPage({ kind: 'image', fileName: 'a.jpg' })],
      new Map(),
    )
    const fresh = reload()
    await fresh.processDocument(id)
    expect((await fresh.loadDocument(id))?.pages[0]?.status).toBe('done')
  })

  it('searches, renames and deletes documents', async () => {
    const store = useDocumentsStore()
    const first = await store.createFromBatch(
      [batchPage({ kind: 'image', fileName: 'a.jpg' })],
      new Map(),
    )
    await store.processDocument(first)
    const second = await store.createFromBatch(
      [batchPage({ kind: 'pdf', fileName: 'b.pdf', sourceId: 's2', pageNumber: 1 })],
      new Map([['s2', new Blob(['%PDF'])]]),
    )
    await store.processDocument(second)

    expect(store.search('recognised').map((summary) => summary.id)).toEqual([first])
    expect(store.search('PDF from').map((summary) => summary.id)).toEqual([second])
    expect(store.search('')).toHaveLength(2)

    await store.renameDocument(first, '  Biology homework ')
    expect(store.search('biology').map((summary) => summary.title)).toEqual(['Biology homework'])

    await store.deleteDocument(second)
    const fresh = reload()
    await fresh.loadSummaries()
    expect(fresh.summaries.map((summary) => summary.id)).toEqual([first])
    expect(await fresh.loadDocument(second)).toBeUndefined()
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
