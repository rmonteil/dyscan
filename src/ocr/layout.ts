/** Axis-aligned box in page image pixels. */
export interface Box {
  x0: number
  y0: number
  x1: number
  y1: number
}

export interface OcrWord {
  text: string
  box: Box
  /** 0 to 100. */
  confidence: number
}

export interface OcrLine {
  text: string
  box: Box
  /** Height of the text line (ascender to descender), in pixels. */
  lineHeight: number
  /** 0 to 100. */
  confidence: number
  words: OcrWord[]
}

/** Lines that read as one paragraph: they are reflowed together when the text is redrawn. */
export interface OcrParagraph {
  box: Box
  lines: OcrLine[]
  /** Text typed by the user to fix recognition mistakes; replaces the recognised lines. */
  correctedText?: string
  /** Where the reader chose to place the rewritten text, instead of `box`. */
  textBox?: Box
  /** Set by the reader for text that is not worth rewriting (a misread drawing, a logo…). */
  ignored?: boolean
}

/** Where the rewritten text of a paragraph goes. */
export function textBoxOf(paragraph: OcrParagraph): Box {
  return paragraph.textBox ?? paragraph.box
}

/** Text of a paragraph: the user's correction, or the recognised lines joined by spaces. */
export function paragraphText(paragraph: OcrParagraph): string {
  return paragraph.correctedText ?? paragraph.lines.map((line) => line.text).join(' ')
}

export type LayoutSource = 'tesseract' | 'pdf-text'

/** Text found on one page, with its position on the page image. */
export interface PageLayout {
  source: LayoutSource
  width: number
  height: number
  paragraphs: OcrParagraph[]
}

export function boxWidth(box: Box): number {
  return box.x1 - box.x0
}

export function boxHeight(box: Box): number {
  return box.y1 - box.y0
}

export function unionBox(boxes: readonly Box[]): Box {
  const [first, ...rest] = boxes
  if (!first) return { x0: 0, y0: 0, x1: 0, y1: 0 }
  return rest.reduce(
    (acc, box) => ({
      x0: Math.min(acc.x0, box.x0),
      y0: Math.min(acc.y0, box.y0),
      x1: Math.max(acc.x1, box.x1),
      y1: Math.max(acc.y1, box.y1),
    }),
    { ...first },
  )
}

/** Plain text of a page: lines joined by spaces, paragraphs by blank lines. */
export function layoutText(layout: PageLayout): string {
  return layout.paragraphs.map(paragraphText).join('\n\n')
}

/** Height of a lowercase letter without ascender, as a share of the font size, in common fonts. */
const X_HEIGHT_RATIO = 0.48

/**
 * Font size of a line of text, in pixels, from the heights of its words. Tesseract's own row
 * height varies a lot between lines of the same size, but the shortest word of a line ("un",
 * "a", "or") is x-height tall, which follows the font size closely. Lines with too few words
 * fall back to their box height.
 */
export function estimateLineHeight(wordHeights: readonly number[], boxHeight: number): number {
  // Very short marks (commas, dots) are not letters.
  const heights = wordHeights.filter((height) => height >= boxHeight * 0.35)
  if (heights.length < 3) return boxHeight
  const estimate = Math.min(...heights) / X_HEIGHT_RATIO
  return Math.min(Math.max(estimate, boxHeight * 0.75), boxHeight * 1.6)
}

/**
 * Groups lines into paragraphs. A line continues a paragraph when it sits just
 * below that paragraph's last line, overlaps it horizontally and has a similar
 * size; otherwise it starts a new one. Lines may be interleaved across columns.
 */
export function groupLinesIntoParagraphs(lines: readonly OcrLine[]): OcrParagraph[] {
  const groups: OcrLine[][] = []
  for (const line of lines) {
    const group = groups.find((candidate) => {
      const last = candidate.at(-1)
      return last !== undefined && continuesParagraph(last, line)
    })
    if (group) group.push(line)
    else groups.push([line])
  }
  return groups.map((group) => ({ box: unionBox(group.map((line) => line.box)), lines: group }))
}

function continuesParagraph(previous: OcrLine, line: OcrLine): boolean {
  const size = Math.max(previous.lineHeight, line.lineHeight)
  const sizeRatio = size / Math.max(1, Math.min(previous.lineHeight, line.lineHeight))
  if (sizeRatio > 1.3) return false
  const gap = line.box.y0 - previous.box.y1
  if (gap < -size * 0.5 || gap > size * 1.2) return false
  return line.box.x0 < previous.box.x1 && line.box.x1 > previous.box.x0
}
