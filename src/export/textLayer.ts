import { isRewritten, type Box, type PageLayout } from '@/ocr/layout'

/** A line of text and where it sits on the page image, in image pixels. */
export interface TextLine {
  text: string
  box: Box
}

/**
 * Lines of a page as the reader sees them. A corrected paragraph keeps the boxes of its
 * recognised lines, with its words shared between them in reading order.
 */
export function textLines(layout: PageLayout): TextLine[] {
  return layout.paragraphs.flatMap((paragraph) => {
    if (!isRewritten(paragraph)) return []
    if (paragraph.correctedText === undefined) {
      return paragraph.lines.map((line) => ({ text: line.text, box: line.box }))
    }
    const words = paragraph.correctedText.split(/\s+/).filter(Boolean)
    const count = paragraph.lines.length
    return paragraph.lines
      .map((line, index) => ({
        text: words
          .slice(
            Math.round((index * words.length) / count),
            Math.round(((index + 1) * words.length) / count),
          )
          .join(' '),
        box: line.box,
      }))
      .filter((line) => line.text !== '')
  })
}

/** Windows-1252 codes of the characters outside Latin-1. */
const CP1252: Readonly<Record<string, number>> = {
  '€': 0x80,
  '‚': 0x82,
  ƒ: 0x83,
  '„': 0x84,
  '…': 0x85,
  '†': 0x86,
  '‡': 0x87,
  ˆ: 0x88,
  '‰': 0x89,
  Š: 0x8a,
  '‹': 0x8b,
  Œ: 0x8c,
  Ž: 0x8e,
  '‘': 0x91,
  '’': 0x92,
  '“': 0x93,
  '”': 0x94,
  '•': 0x95,
  '–': 0x96,
  '—': 0x97,
  '˜': 0x98,
  '™': 0x99,
  š: 0x9a,
  '›': 0x9b,
  œ: 0x9c,
  ž: 0x9e,
  Ÿ: 0x9f,
}

const QUESTION_MARK = 0x3f

/**
 * Bytes of a PDF literal string in WinAnsiEncoding, the encoding of the standard fonts.
 * It covers English and French; other characters become "?".
 */
export function winAnsiString(text: string): number[] {
  const bytes = [0x28]
  for (const char of text.normalize('NFC')) {
    const code = char.codePointAt(0) ?? QUESTION_MARK
    let byte =
      CP1252[char] ??
      (code >= 0x20 && code <= 0xff && (code < 0x7f || code >= 0xa0) ? code : QUESTION_MARK)
    if (char === ' ') byte = 0x20
    // ( ) and \ are escaped with a backslash.
    if (byte === 0x28 || byte === 0x29 || byte === 0x5c) bytes.push(0x5c)
    bytes.push(byte)
  }
  bytes.push(0x29)
  return bytes
}

/** Average advance of a Helvetica character, as a fraction of the font size. */
const AVERAGE_ADVANCE = 0.5
const format = (value: number) => String(Math.round(value * 100) / 100)

/**
 * Content stream operators that draw the lines as invisible text (render mode 3) over the
 * page image, so the PDF can be searched, selected and read aloud. `scale` converts image
 * pixels to points; `pageHeight` is in points. The font resource is /F1.
 */
export function invisibleTextOperators(
  lines: readonly TextLine[],
  scale: number,
  pageHeight: number,
): number[] {
  if (lines.length === 0) return []
  const bytes: number[] = []
  const ascii = (text: string) => {
    for (let i = 0; i < text.length; i++) bytes.push(text.charCodeAt(i))
  }
  ascii('\nBT 3 Tr\n')
  for (const line of lines) {
    const height = (line.box.y1 - line.box.y0) * scale
    const width = (line.box.x1 - line.box.x0) * scale
    const size = Math.max(height * 0.85, 1)
    const natural = Array.from(line.text).length * AVERAGE_ADVANCE * size
    const stretch = natural > 0 ? (100 * width) / natural : 100
    const baseline = pageHeight - line.box.y1 * scale + height * 0.2
    ascii(
      `/F1 ${format(size)} Tf ${format(stretch)} Tz 1 0 0 1 ${format(line.box.x0 * scale)} ${format(baseline)} Tm `,
    )
    bytes.push(...winAnsiString(line.text))
    ascii(' Tj\n')
  }
  ascii('ET')
  return bytes
}
