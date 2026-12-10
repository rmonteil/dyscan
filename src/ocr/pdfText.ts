import { Util, getDocument, type PDFDocumentProxy } from 'pdfjs-dist'
import type { TextItem } from 'pdfjs-dist/types/src/display/api'
import { pdfRenderScale } from '@/lib/pdf'
import { groupLinesIntoParagraphs, type PageLayout } from './layout'
import { linesFromTextItems, type PositionedText } from './textItems'

/** Below this many characters, a PDF page is treated as a scan and goes through OCR. */
const MIN_TEXT_LENGTH = 20

const openDocuments = new WeakMap<Blob, Promise<PDFDocumentProxy>>()

function openPdf(file: Blob): Promise<PDFDocumentProxy> {
  let pending = openDocuments.get(file)
  if (!pending) {
    pending = file
      .arrayBuffer()
      .then((buffer) => getDocument({ data: new Uint8Array(buffer) }).promise)
    openDocuments.set(file, pending)
  }
  return pending
}

function isTextItem(item: object): item is TextItem {
  return 'str' in item && 'transform' in item
}

/**
 * Reads the text layer of a PDF page, placed on the page image rendered by
 * renderPdfPages. Returns null when the page has no usable text (a scan).
 */
export async function extractPdfTextLayout(
  file: Blob,
  pageNumber: number,
): Promise<PageLayout | null> {
  const pdf = await openPdf(file)
  const page = await pdf.getPage(pageNumber)
  const viewport = page.getViewport({ scale: pdfRenderScale(page.getViewport({ scale: 1 })) })
  const content = await page.getTextContent()

  const items: PositionedText[] = content.items.filter(isTextItem).map((item) => {
    const transform = Util.transform(viewport.transform, item.transform) as number[]
    const [, , c = 0, d = 0, e = 0, f = 0] = transform
    return {
      text: item.str,
      x: e,
      baseline: f,
      width: item.width * viewport.scale,
      fontSize: Math.hypot(c, d),
    }
  })

  const length = items.reduce((total, item) => total + item.text.trim().length, 0)
  if (length < MIN_TEXT_LENGTH) return null

  return {
    source: 'pdf-text',
    width: Math.round(viewport.width),
    height: Math.round(viewport.height),
    paragraphs: groupLinesIntoParagraphs(linesFromTextItems(items)),
  }
}
