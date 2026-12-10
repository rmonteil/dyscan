import { GlobalWorkerOptions, getDocument } from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import { MAX_PAGE_SIDE, encodeCanvas, fitWithin, type EncodedImage } from './image'

GlobalWorkerOptions.workerSrc = workerUrl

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
      const base = page.getViewport({ scale: 1 })
      const target = fitWithin(base, MAX_PAGE_SIDE)
      const viewport = page.getViewport({ scale: target.width / base.width })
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
