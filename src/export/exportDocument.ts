import { renderPage, shiftY } from '@/render/renderPage'
import type { ReadingSettings } from '@/render/settings'
import type { DyscanDocument } from '@/stores/documents'
import { buildImagePdf, fileNameFor, type PdfImagePage } from './pdf'
import { textLines } from './textLayer'

/** Renders every page in the reading font and puts them in a PDF file. */
export async function exportDocumentPdf(
  document: DyscanDocument,
  settings: ReadingSettings,
  title: string,
  onProgress: (done: number, total: number) => void = () => undefined,
): Promise<File> {
  const pages: PdfImagePage[] = []
  for (const page of document.pages) {
    // A page whose text could not be read is exported as it is.
    const layout = page.layout ?? {
      source: 'tesseract' as const,
      width: page.width,
      height: page.height,
      paragraphs: [],
    }
    const rendered = await renderPage(page.image, layout, settings, 'image/jpeg')
    // The text layer follows the text where the page grew to keep it at its size.
    const lines = textLines(layout).map(({ text, box }) => {
      const dy = shiftY(box.y0, rendered.insertions) - box.y0
      return { text, box: { ...box, y0: box.y0 + dy, y1: box.y1 + dy } }
    })
    pages.push({
      jpeg: new Uint8Array(await rendered.image.arrayBuffer()),
      width: rendered.width,
      height: rendered.height,
      lines,
    })
    onProgress(pages.length, document.pages.length)
  }
  return new File([buildImagePdf(pages, title)], fileNameFor(title, 'pdf'), {
    type: 'application/pdf',
  })
}
