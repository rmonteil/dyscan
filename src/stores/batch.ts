import { defineStore } from 'pinia'
import { computed, ref, shallowRef } from 'vue'
import { moveItem } from '@/lib/array'
import {
  cropImage,
  isPdf,
  isSupportedImage,
  normalizeImage,
  warpImage,
  type CropRect,
  type EncodedImage,
  type QuarterTurn,
} from '@/lib/image'
import type { Quad } from '@/lib/geometry'
import type { renderPdfPages } from '@/lib/pdf'

export type PageOrigin =
  | { kind: 'image'; fileName: string }
  | { kind: 'pdf'; fileName: string; sourceId: string; pageNumber: number }

export interface BatchPage {
  id: string
  image: Blob
  width: number
  height: number
  /** Object URL of `image`, revoked when the page leaves the batch. */
  previewUrl: string
  origin: PageOrigin
}

export interface ImportError {
  fileName: string
  reason: 'unsupported' | 'unreadable'
}

/** Image and PDF processing, injectable so the store can be tested without a browser canvas. */
export interface BatchProcessors {
  normalizeImage: (source: Blob, turn?: QuarterTurn) => Promise<EncodedImage>
  cropImage: (source: Blob, rect: CropRect) => Promise<EncodedImage>
  warpImage: (source: Blob, quad: Quad) => Promise<EncodedImage>
  renderPdfPages: typeof renderPdfPages
  createObjectUrl: (blob: Blob) => string
  revokeObjectUrl: (url: string) => void
}

const browserProcessors: BatchProcessors = {
  normalizeImage,
  cropImage,
  warpImage,
  // pdf.js is large: load it only when a PDF is imported.
  renderPdfPages: async (...args) => (await import('@/lib/pdf')).renderPdfPages(...args),
  createObjectUrl: (blob) => URL.createObjectURL(blob),
  revokeObjectUrl: (url) => {
    URL.revokeObjectURL(url)
  },
}

let processors: BatchProcessors = browserProcessors

/** Replaces the image and PDF processors (tests only). */
export function setBatchProcessors(next: BatchProcessors): void {
  processors = next
}

export const useBatchStore = defineStore('batch', () => {
  const pages = ref<BatchPage[]>([])
  /** Original PDF files, kept to extract their text layer later. */
  const sources = shallowRef(new Map<string, Blob>())
  const errors = ref<ImportError[]>([])
  const pendingFiles = ref(0)

  const isImporting = computed(() => pendingFiles.value > 0)
  const isEmpty = computed(() => pages.value.length === 0)

  function makePage(encoded: EncodedImage, origin: PageOrigin): BatchPage {
    return {
      id: crypto.randomUUID(),
      image: encoded.blob,
      width: encoded.width,
      height: encoded.height,
      previewUrl: processors.createObjectUrl(encoded.blob),
      origin,
    }
  }

  async function importFile(file: File): Promise<void> {
    if (isPdf(file)) {
      const sourceId = crypto.randomUUID()
      sources.value.set(sourceId, file)
      await processors.renderPdfPages(file, (encoded, pageNumber) => {
        pages.value.push(
          makePage(encoded, { kind: 'pdf', fileName: file.name, sourceId, pageNumber }),
        )
      })
      return
    }
    if (isSupportedImage(file)) {
      const encoded = await processors.normalizeImage(file)
      pages.value.push(makePage(encoded, { kind: 'image', fileName: file.name }))
      return
    }
    errors.value.push({ fileName: file.name, reason: 'unsupported' })
  }

  /** Imports run one after another, so pages keep the order in which files were added. */
  let importQueue: Promise<void> = Promise.resolve()

  /** Adds files in the order given; a file that fails is reported and skipped. */
  function addFiles(files: Iterable<File>): Promise<void> {
    const list = [...files]
    pendingFiles.value += list.length
    importQueue = importQueue.then(async () => {
      for (const file of list) {
        try {
          await importFile(file)
        } catch {
          errors.value.push({ fileName: file.name, reason: 'unreadable' })
        } finally {
          pendingFiles.value -= 1
        }
      }
    })
    return importQueue
  }

  function indexOf(id: string): number {
    return pages.value.findIndex((page) => page.id === id)
  }

  function removePage(id: string): void {
    const index = indexOf(id)
    const page = pages.value[index]
    if (!page) return
    processors.revokeObjectUrl(page.previewUrl)
    pages.value.splice(index, 1)
    if (page.origin.kind === 'pdf') {
      const { sourceId } = page.origin
      const stillUsed = pages.value.some(
        (other) => other.origin.kind === 'pdf' && other.origin.sourceId === sourceId,
      )
      if (!stillUsed) sources.value.delete(sourceId)
    }
  }

  function movePage(id: string, offset: number): void {
    const index = indexOf(id)
    if (index === -1) return
    pages.value = moveItem(pages.value, index, index + offset)
  }

  /** Turns a page a quarter turn clockwise. */
  async function rotatePage(id: string): Promise<void> {
    const page = pages.value[indexOf(id)]
    if (!page) return
    const encoded = await processors.normalizeImage(page.image, 90)
    const current = pages.value[indexOf(id)]
    if (!current) return
    processors.revokeObjectUrl(current.previewUrl)
    Object.assign(current, {
      image: encoded.blob,
      width: encoded.width,
      height: encoded.height,
      previewUrl: processors.createObjectUrl(encoded.blob),
    })
  }

  /**
   * Keeps only part of a page. A cropped PDF page no longer matches its text layer, so its
   * text is then read with OCR like a photo.
   */
  async function cropPage(id: string, rect: CropRect): Promise<void> {
    const page = pages.value[indexOf(id)]
    if (!page) return
    const encoded = await processors.cropImage(page.image, rect)
    const current = pages.value[indexOf(id)]
    if (!current) return
    processors.revokeObjectUrl(current.previewUrl)
    Object.assign(current, {
      image: encoded.blob,
      width: encoded.width,
      height: encoded.height,
      previewUrl: processors.createObjectUrl(encoded.blob),
      origin: { kind: 'image', fileName: current.origin.fileName },
    })
  }

  /** Flattens a sheet photographed at an angle, from its four corners. Like a crop, a PDF
   * page then loses its text layer and is read with OCR. */
  async function straightenPage(id: string, quad: Quad): Promise<void> {
    const page = pages.value[indexOf(id)]
    if (!page) return
    const encoded = await processors.warpImage(page.image, quad)
    const current = pages.value[indexOf(id)]
    if (!current) return
    processors.revokeObjectUrl(current.previewUrl)
    Object.assign(current, {
      image: encoded.blob,
      width: encoded.width,
      height: encoded.height,
      previewUrl: processors.createObjectUrl(encoded.blob),
      origin: { kind: 'image', fileName: current.origin.fileName },
    })
  }

  /** Pages being turned, cropped or straightened, shown with a loader. */
  const busyIds = ref(new Set<string>())

  async function whileBusy(id: string, work: () => Promise<void>): Promise<void> {
    busyIds.value.add(id)
    try {
      await work()
    } finally {
      busyIds.value.delete(id)
    }
  }

  function dismissErrors(): void {
    errors.value = []
  }

  function clear(): void {
    for (const page of pages.value) processors.revokeObjectUrl(page.previewUrl)
    pages.value = []
    sources.value = new Map()
    errors.value = []
  }

  return {
    pages,
    sources,
    errors,
    isImporting,
    isEmpty,
    addFiles,
    removePage,
    movePage,
    busyIds,
    rotatePage: (id: string) => whileBusy(id, () => rotatePage(id)),
    cropPage: (id: string, rect: CropRect) => whileBusy(id, () => cropPage(id, rect)),
    straightenPage: (id: string, quad: Quad) => whileBusy(id, () => straightenPage(id, quad)),
    dismissErrors,
    clear,
  }
})
