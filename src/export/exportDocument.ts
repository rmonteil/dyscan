import { renderPage } from '@/render/renderPage'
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
    const { image } = await renderPage(page.image, layout, settings, 'image/jpeg')
    pages.push({
      jpeg: new Uint8Array(await image.arrayBuffer()),
      width: layout.width,
      height: layout.height,
      lines: textLines(layout),
    })
    onProgress(pages.length, document.pages.length)
  }
  return new File([buildImagePdf(pages, title)], fileNameFor(title, 'pdf'), {
    type: 'application/pdf',
  })
}
