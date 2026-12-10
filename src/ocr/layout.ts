import { percentile } from '@/render/pixels'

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

/** Paragraphs recognised with less confidence than this are left as they are on the image. */
export const MIN_CONFIDENCE = 45
/** Paragraphs of fewer than four letters need more confidence to be rewritten. */
const SHORT_MIN_CONFIDENCE = 75

/**
 * Whether a paragraph's text is rewritten: not when the reader chose to leave it, nor when
 * recognition is too unsure (drawings and textures read as letters), unless the reader
 * corrected or moved it.
 */
export function isRewritten(paragraph: OcrParagraph): boolean {
  if (paragraph.ignored === true) return false
  if (paragraph.correctedText !== undefined || paragraph.textBox !== undefined) return true
  // Stray marks read from drawings ("|", "/", "©") are not text.
  if (!/\p{L}{2}|\p{N}/u.test(paragraphText(paragraph))) return false
  const { lines } = paragraph
  const confidence =
    lines.reduce((total, line) => total + line.confidence, 0) / Math.max(1, lines.length)
  // A few letters read with doubt are usually a smudge, a texture or text showing through.
  const letters = paragraphText(paragraph).replace(/[^\p{L}\p{N}]/gu, '').length
  return confidence >= (letters < 4 ? SHORT_MIN_CONFIDENCE : MIN_CONFIDENCE)
}

/** Words below this confidence are noise: dotted lines, textures, bits of drawings. */
const NOISE_CONFIDENCE = 30
/** Dotted or dashed lines to write on, which are part of the page, not text. */
const LEADER = /^[.…_\-–—·:;,'"*~=|]{3,}$/u
/** A gap wider than this many line heights between two words separates columns. */
const COLUMN_GAP = 1.5

/** The side of a table cell or box, read as a letter-like mark. */
const RULING = /^[|¦[\]\\/]+$/u

function isNoise(word: OcrWord): boolean {
  const text = cleanWord(word.text)
  return text === '' || word.confidence < NOISE_CONFIDENCE || LEADER.test(text) || RULING.test(text)
}

/**
 * A word without the table borders or dotted lines read stuck to it ("|mange", "lave|",
 * "chat.....").
 */
function cleanWord(text: string): string {
  return text
    .trim()
    .replace(/^\|+|\|+$/gu, '')
    .replace(/^[.…_]{2,}|(?<=\p{L})[.…_]{2,}$/gu, '')
}

/**
 * Splits a recognised line into the runs of words that belong together. Tesseract often reads
 * across table cells and columns as one line, and includes dotted lines or textures as words:
 * splitting at wide gaps keeps columns apart, and leaving noise out keeps it on the page as it
 * is, instead of erasing it.
 */
export function splitLine(line: OcrLine): OcrLine[] {
  if (line.words.length === 0) return [line]
  // A crooked line, or a table border read with it, makes the line box much taller than its
  // words: the gap between columns follows the height of the words themselves.
  const wordHeights = line.words.filter((word) => !isNoise(word)).map((word) => boxHeight(word.box))
  const wordScale = wordHeights.length > 0 ? percentile(wordHeights, 0.5) * 1.2 : line.lineHeight
  const columnGap = Math.min(line.lineHeight, wordScale) * COLUMN_GAP
  const runs: OcrWord[][] = []
  let current: OcrWord[] = []
  for (const word of line.words) {
    if (isNoise(word)) {
      if (current.length > 0) runs.push(current)
      current = []
      continue
    }
    const previous = current.at(-1)
    if (previous && word.box.x0 - previous.box.x1 > columnGap) {
      runs.push(current)
      current = []
    }
    current.push(word)
  }
  if (current.length > 0) runs.push(current)
  return runs.map((runWords) => {
    const words = runWords.map((word) => ({ ...word, text: cleanWord(word.text) }))
    const box = unionBox(words.map((word) => word.box))
    return {
      text: words.map((word) => word.text).join(' '),
      box,
      lineHeight: estimateLineHeight(
        words.map((word) => boxHeight(word.box)),
        boxHeight(box),
        words.map((word) => word.text),
      ),
      confidence: words.reduce((total, word) => total + word.confidence, 0) / words.length,
      words,
    }
  })
}

/**
 * Joins the pieces of a line that Tesseract read as two blocks, side by side: on a crooked
 * photo, the end of a line may be cut off into a block of its own, sometimes in the middle of
 * a word ("recopia" + "nt le mot"). Takes the lines of each block, and returns them with every
 * such piece appended to the line it continues.
 */
export function joinLineFragments(blocks: readonly (readonly OcrLine[])[]): OcrLine[][] {
  const result = blocks.map((lines) => [...lines])
  for (let changed = true; changed;) {
    changed = false
    outer: for (const [blockIndex, lines] of result.entries()) {
      for (const [lineIndex, line] of lines.entries()) {
        for (const [otherBlockIndex, others] of result.entries()) {
          if (otherBlockIndex === blockIndex) continue
          const pieceIndex = others.findIndex((other) => continuesLine(line, other))
          const piece = others[pieceIndex]
          if (!piece) continue
          lines[lineIndex] = joinLines(line, piece)
          others.splice(pieceIndex, 1)
          changed = true
          break outer
        }
      }
    }
  }
  return result
}

function continuesLine(line: OcrLine, piece: OcrLine): boolean {
  const size = Math.max(line.lineHeight, piece.lineHeight)
  const gap = piece.box.x0 - line.box.x1
  if (gap < -size * 0.2 || gap > size) return false
  if (
    Math.max(line.lineHeight, piece.lineHeight) >
    Math.min(line.lineHeight, piece.lineHeight) * 1.4
  )
    return false
  const overlap = Math.min(line.box.y1, piece.box.y1) - Math.max(line.box.y0, piece.box.y0)
  return overlap >= Math.min(boxHeight(line.box), boxHeight(piece.box)) * 0.4
}

function joinLines(line: OcrLine, piece: OcrLine): OcrLine {
  const last = line.words.at(-1)
  const first = piece.words[0]
  let words = [...line.words, ...piece.words]
  // A word cut in two: its halves almost touch.
  if (last && first && first.box.x0 - last.box.x1 < line.lineHeight * 0.15) {
    words = [
      ...line.words.slice(0, -1),
      {
        text: `${last.text}${first.text}`,
        box: unionBox([last.box, first.box]),
        confidence: Math.min(last.confidence, first.confidence),
      },
      ...piece.words.slice(1),
    ]
  }
  const count = line.words.length + piece.words.length
  return {
    text: words.map((word) => word.text).join(' '),
    box: unionBox([line.box, piece.box]),
    lineHeight:
      (line.lineHeight * line.words.length + piece.lineHeight * piece.words.length) /
      Math.max(1, count),
    confidence:
      (line.confidence * line.words.length + piece.confidence * piece.words.length) /
      Math.max(1, count),
    words,
  }
}

/** Height of a lowercase letter without ascender, as a share of the font size, in common fonts. */
const X_HEIGHT_RATIO = 0.48
/** Height of capitals, ascenders and accents above the baseline, as a share of the font size. */
const ASCENT_RATIO = 0.72
/** Height of a "t", a little shorter than other ascenders. */
const T_RATIO = 0.62
/** Depth of descenders below the baseline, as a share of the font size. */
const DESCENT_RATIO = 0.22
const RISES = /[\p{Lu}\p{N}bdfhikl]|[^\p{ASCII}]/u
const DROPS = /[gjpqyQç]/u

/**
 * Share of the font size a word's box takes, from its letters: "mange" reaches from the
 * x-height to the bottom of the "g", "écrit" from the accent to the baseline.
 */
function wordHeightRatio(text: string): number | null {
  const letters = text.replace(/[^\p{L}\p{N}]/gu, '')
  if (!letters) return null
  const top = RISES.test(letters) ? ASCENT_RATIO : letters.includes('t') ? T_RATIO : X_HEIGHT_RATIO
  return top + (DROPS.test(letters) ? DESCENT_RATIO : 0)
}

/**
 * Font size of a line of text, in pixels, from the heights of its words. Tesseract's own row
 * height varies a lot between lines of the same size. When the words are known, each word's
 * height is divided by the share of the font size its letters take (a word with a descender
 * or an accent is taller than one without at the same size), and the median is kept.
 * Otherwise, the shortest word of a line ("un", "a", "or") is taken to be x-height tall, and
 * lines with too few words fall back to their box height.
 */
export function estimateLineHeight(
  wordHeights: readonly number[],
  boxHeight: number,
  wordTexts?: readonly string[],
): number {
  if (wordTexts) return sizeFromLetters(wordHeights, boxHeight, wordTexts)
  // Very short marks (commas, dots) are not letters.
  const heights = wordHeights.filter((height) => height >= boxHeight * 0.35)
  if (heights.length < 3) return boxHeight
  const estimate = Math.min(...heights) / X_HEIGHT_RATIO
  return Math.min(Math.max(estimate, boxHeight * 0.75), boxHeight * 1.6)
}

function sizeFromLetters(
  wordHeights: readonly number[],
  boxHeight: number,
  wordTexts: readonly string[],
): number {
  const sizes = wordHeights.flatMap((height, index) => {
    const ratio = wordHeightRatio(wordTexts[index] ?? '')
    return ratio === null || height < boxHeight * 0.35 ? [] : [height / ratio]
  })
  if (sizes.length === 0) return boxHeight
  // A word of x-height letters only ("une") is about half as tall as its font size.
  return Math.min(Math.max(percentile(sizes, 0.5), boxHeight * 0.75), boxHeight * 2.2)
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
      return last !== undefined && continuesParagraph(last, line, columnRight(lines, last))
    })
    if (group) group.push(line)
    else groups.push([line])
  }
  return groups.map((group) => ({ box: unionBox(group.map((line) => line.box)), lines: group }))
}

/** Right edge of the column a line is in: the furthest any line over or under it reaches. */
function columnRight(lines: readonly OcrLine[], line: OcrLine): number {
  return Math.max(
    ...lines
      .filter((other) => other.box.x0 < line.box.x1 && other.box.x1 > line.box.x0)
      .map((other) => other.box.x1),
  )
}

function continuesParagraph(previous: OcrLine, line: OcrLine, right: number): boolean {
  const size = Math.max(previous.lineHeight, line.lineHeight)
  const sizeRatio = size / Math.max(1, Math.min(previous.lineHeight, line.lineHeight))
  if (sizeRatio > 1.3) return false
  const gap = line.box.y0 - previous.box.y1
  if (gap < -size * 0.5 || gap > size * PARAGRAPH_GAP) return false
  if (line.box.x0 >= previous.box.x1 || line.box.x1 <= previous.box.x0) return false
  return !centredApart(previous, line, size) && !endsItem(previous, line, size, right)
}

/**
 * Whether two lines of different lengths are centred on the same axis: each is its own item
 * (worksheet sentences, a poem), not the wrapped lines of a paragraph.
 */
function centredApart(previous: OcrLine, line: OcrLine, size: number): boolean {
  const left = line.box.x0 - previous.box.x0
  const rightShift = line.box.x1 - previous.box.x1
  return Math.abs(left) > size && Math.abs(left + rightShift) < size * 0.5
}

/** Lines further apart than this many line heights are separate paragraphs. */
const PARAGRAPH_GAP = 0.9
const SENTENCE_END = /[.!?:;]["»”)]*$/u
const SENTENCE_START = /^["«“(]*[\p{Lu}\p{N}]/u

/**
 * Whether a line ends a list item rather than wrapping into the next one, as the centred
 * sentences of a worksheet do: a sentence ends where the next one starts, and either the lines
 * do not share a left edge, or the next line's first word would have fitted at the end of the
 * line (text that wraps fills its line, up to the right edge of its column).
 */
function endsItem(previous: OcrLine, line: OcrLine, size: number, right: number): boolean {
  if (!SENTENCE_END.test(previous.text) || !SENTENCE_START.test(line.text)) return false
  if (Math.abs(line.box.x0 - previous.box.x0) > size * 0.3) return true
  const first = line.words[0]
  const firstWidth = first ? boxWidth(first.box) : boxWidth(line.box)
  return right - previous.box.x1 > firstWidth + size * 0.3
}
