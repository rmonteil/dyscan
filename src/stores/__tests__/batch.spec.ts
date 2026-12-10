import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'

vi.mock('@/lib/pdf', () => ({ renderPdfPages: vi.fn() }))

import { setBatchProcessors, useBatchStore, type BatchProcessors } from '@/stores/batch'

function encoded(label: string, width = 100, height = 200) {
  return { blob: new Blob([label], { type: 'image/webp' }), width, height }
}

let revoked: string[]
let urlCounter: number

beforeEach(() => {
  setActivePinia(createPinia())
  revoked = []
  urlCounter = 0
  const processors: BatchProcessors = {
    normalizeImage: vi.fn((_source: Blob, turn = 0) =>
      Promise.resolve(turn === 90 ? encoded('rotated', 200, 100) : encoded('image')),
    ),
    cropImage: vi.fn(() => Promise.resolve(encoded('cropped', 50, 60))),
    warpImage: vi.fn(() => Promise.resolve(encoded('flat', 70, 90))),
    renderPdfPages: vi.fn(async (_file, onPage) => {
      await onPage(encoded('pdf-1'), 1, 2)
      await onPage(encoded('pdf-2'), 2, 2)
      return 2
    }),
    createObjectUrl: () => `blob:${String(++urlCounter)}`,
    revokeObjectUrl: (url) => revoked.push(url),
  }
  setBatchProcessors(processors)
})

const jpeg = (name: string) => new File(['x'], name, { type: 'image/jpeg' })
const pdf = (name: string) => new File(['%PDF'], name, { type: 'application/pdf' })

describe('batch store', () => {
  it('adds images and every page of a PDF, in order', async () => {
    const store = useBatchStore()
    await store.addFiles([jpeg('a.jpg'), pdf('b.pdf'), jpeg('c.jpg')])
    expect(store.pages.map((page) => page.origin.fileName)).toEqual([
      'a.jpg',
      'b.pdf',
      'b.pdf',
      'c.jpg',
    ])
    expect(store.sources.size).toBe(1)
    expect(store.isImporting).toBe(false)
  })

  it('keeps the order of files added while an import is still running', async () => {
    const store = useBatchStore()
    let release: () => void = () => undefined
    const slow = new Promise<void>((resolve) => {
      release = resolve
    })
    setBatchProcessors({
      normalizeImage: vi.fn(async (source: Blob) => {
        if ((source as File).name === 'slow.jpg') await slow
        return encoded('image')
      }),
      cropImage: vi.fn(),
      warpImage: vi.fn(),
      renderPdfPages: vi.fn(),
      createObjectUrl: () => 'blob:x',
      revokeObjectUrl: () => undefined,
    })
    const first = store.addFiles([jpeg('slow.jpg')])
    const second = store.addFiles([jpeg('fast.jpg')])
    release()
    await Promise.all([first, second])
    expect(store.pages.map((page) => page.origin.fileName)).toEqual(['slow.jpg', 'fast.jpg'])
  })

  it('reports unsupported files and keeps going', async () => {
    const store = useBatchStore()
    await store.addFiles([new File(['x'], 'notes.txt', { type: 'text/plain' }), jpeg('a.jpg')])
    expect(store.errors).toEqual([{ fileName: 'notes.txt', reason: 'unsupported' }])
    expect(store.pages).toHaveLength(1)
  })

  it('reports files that cannot be decoded', async () => {
    const store = useBatchStore()
    setBatchProcessors({
      normalizeImage: () => Promise.reject(new Error('corrupt')),
      cropImage: vi.fn(),
      warpImage: vi.fn(),
      renderPdfPages: vi.fn(),
      createObjectUrl: () => 'blob:x',
      revokeObjectUrl: () => undefined,
    })
    await store.addFiles([jpeg('broken.jpg')])
    expect(store.errors).toEqual([{ fileName: 'broken.jpg', reason: 'unreadable' }])
  })

  it('moves, rotates and removes pages', async () => {
    const store = useBatchStore()
    await store.addFiles([jpeg('a.jpg'), jpeg('b.jpg')])
    const [first, second] = store.pages.map((page) => page.id)
    if (!first || !second) throw new Error('pages missing')

    store.movePage(first, 1)
    expect(store.pages.map((page) => page.id)).toEqual([second, first])

    await store.rotatePage(first)
    const rotated = store.pages.find((page) => page.id === first)
    expect(rotated).toMatchObject({ width: 200, height: 100 })
    expect(revoked).toContain('blob:1')

    store.removePage(second)
    expect(store.pages.map((page) => page.id)).toEqual([first])
  })

  it('crops a page, and reads a cropped PDF page with OCR', async () => {
    const store = useBatchStore()
    await store.addFiles([pdf('b.pdf')])
    const page = store.pages[0]
    if (!page) throw new Error('page missing')
    const previous = page.previewUrl

    await store.cropPage(page.id, { x: 0.1, y: 0.1, width: 0.5, height: 0.3 })
    expect(store.pages[0]).toMatchObject({
      width: 50,
      height: 60,
      origin: { kind: 'image', fileName: 'b.pdf' },
    })
    expect(revoked).toContain(previous)
  })

  it('forgets a PDF once all its pages are removed', async () => {
    const store = useBatchStore()
    await store.addFiles([pdf('b.pdf')])
    for (const page of [...store.pages]) store.removePage(page.id)
    expect(store.sources.size).toBe(0)
    expect(store.isEmpty).toBe(true)
  })
})
