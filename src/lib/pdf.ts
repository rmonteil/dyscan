import { GlobalWorkerOptions, getDocument } from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import { MAX_PAGE_SIDE, encodeCanvas, fitWithin, type EncodedImage } from './image'

GlobalWorkerOptions.workerSrc = workerUrl

/** Scale at which a PDF page is rendered, so its longest side is {@link MAX_PAGE_SIDE}. */
export function pdfRenderScale(base: { width: number; height: number }): number {
  return fitWithin(base, MAX_PAGE_SIDE).width / base.width
}

/**
 * Renders every page of a PDF to an image, one page at a time, calling
 * `onPage` as soon as each page is ready.
 */
export async function renderPdfPages(
  file: Blob,
  onPage: (page: EncodedImage, pageNumber: number, pageCount: number) => void | Promise<void>,
): Promise<number> {
  const data = new Uint8Array(await file.arrayBuffer())
  const loadingTask = getDocument({ data })
  const pdf = await loadingTask.promise
  try {
    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
      const page = await pdf.getPage(pageNumber)
      const viewport = page.getViewport({ scale: pdfRenderScale(page.getViewport({ scale: 1 })) })
      const canvas = document.createElement('canvas')
      canvas.width = Math.round(viewport.width)
      canvas.height = Math.round(viewport.height)
      await page.render({ canvas, viewport }).promise
      await onPage(await encodeCanvas(canvas), pageNumber, pdf.numPages)
      page.cleanup()
    }
    return pdf.numPages
  } finally {
    await loadingTask.destroy()
  }
}
