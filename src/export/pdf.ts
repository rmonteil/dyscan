import { invisibleTextOperators, type TextLine } from './textLayer'

/** One page of a PDF: a JPEG image that fills the page, with its text underneath. */
export interface PdfImagePage {
  jpeg: Uint8Array
  width: number
  height: number
  /** Text drawn invisibly over the image, in image pixels. */
  lines?: readonly TextLine[]
}

/** Width of every page, in points: the width of an A4 sheet. */
export const PAGE_WIDTH = 595.28

const encoder = new TextEncoder()

/** A PDF text string, as UTF-16BE so that accents and any script survive. */
export function pdfString(text: string): string {
  let hex = 'FEFF'
  for (let i = 0; i < text.length; i++) {
    hex += text.charCodeAt(i).toString(16).padStart(4, '0').toUpperCase()
  }
  return `<${hex}>`
}

const format = (value: number) => String(Math.round(value * 100) / 100)

/**
 * Builds a PDF with one JPEG image per page. JPEG data is embedded as is (DCTDecode),
 * so this needs no PDF library and does not re-encode the pages.
 */
export function buildImagePdf(
  pages: readonly PdfImagePage[],
  title: string,
): Uint8Array<ArrayBuffer> {
  const chunks: Uint8Array[] = []
  const offsets: number[] = []
  let length = 0

  const push = (chunk: Uint8Array | string) => {
    const bytes = typeof chunk === 'string' ? encoder.encode(chunk) : chunk
    chunks.push(bytes)
    length += bytes.length
  }
  const object = (id: number, body: string, stream?: Uint8Array) => {
    offsets[id] = length
    push(`${String(id)} 0 obj\n${body}\n`)
    if (stream) {
      push('stream\n')
      push(stream)
      push('\nendstream\n')
    }
    push('endobj\n')
  }

  // Objects: 1 catalog, 2 page tree, 3 info, 4 font, then 3 per page (page, content, image).
  const pageId = (index: number) => 5 + index * 3
  push('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n')
  object(1, '<< /Type /Catalog /Pages 2 0 R >>')
  const kids = pages.map((_, index) => `${String(pageId(index))} 0 R`).join(' ')
  object(2, `<< /Type /Pages /Kids [${kids}] /Count ${String(pages.length)} >>`)
  object(3, `<< /Title ${pdfString(title)} /Producer (Dyscan) >>`)
  object(4, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>')

  pages.forEach((page, index) => {
    const id = pageId(index)
    const pageWidth = PAGE_WIDTH
    const pageHeight = (PAGE_WIDTH * page.height) / page.width
    const content = new Uint8Array([
      ...encoder.encode(`q ${format(pageWidth)} 0 0 ${format(pageHeight)} 0 0 cm /Im0 Do Q`),
      ...invisibleTextOperators(page.lines ?? [], pageWidth / page.width, pageHeight),
    ])
    object(
      id,
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${format(pageWidth)} ${format(pageHeight)}] ` +
        `/Resources << /XObject << /Im0 ${String(id + 2)} 0 R >> /Font << /F1 4 0 R >> >> /Contents ${String(id + 1)} 0 R >>`,
    )
    object(id + 1, `<< /Length ${String(content.length)} >>`, content)
    object(
      id + 2,
      `<< /Type /XObject /Subtype /Image /Width ${String(page.width)} /Height ${String(page.height)} ` +
        `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${String(page.jpeg.length)} >>`,
      page.jpeg,
    )
  })

  const count = 5 + pages.length * 3
  const xref = length
  push(`xref\n0 ${String(count)}\n0000000000 65535 f \n`)
  for (let id = 1; id < count; id++) {
    push(`${String(offsets[id] ?? 0).padStart(10, '0')} 00000 n \n`)
  }
  push(
    `trailer\n<< /Size ${String(count)} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${String(xref)}\n%%EOF\n`,
  )

  const result = new Uint8Array(length)
  let position = 0
  for (const chunk of chunks) {
    result.set(chunk, position)
    position += chunk.length
  }
  return result
}

/** A file name for a document, without characters that file systems reject. */
export function fileNameFor(title: string, extension: string): string {
  const base = title
    .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80)
  return `${base || 'Dyscan'}.${extension}`
}
