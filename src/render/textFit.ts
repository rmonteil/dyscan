/** Measures the width of a text at a given font size, in pixels. */
export type Measure = (text: string, fontSize: number) => number

export interface FitRequest {
  text: string
  /** Space the original paragraph used. */
  width: number
  height: number
  /** Extra height available below the paragraph before it would cover something else. */
  extraHeight: number
  /** Font size matching the original text. */
  fontSize: number
  /** Smallest acceptable font size. */
  minFontSize: number
  /** Distance between lines as a multiple of the font size. */
  lineSpacing: number
  measure: Measure
}

export interface FitResult {
  fontSize: number
  lineHeight: number
  lines: string[]
  /** Height the text takes. */
  height: number
  /** False when even the smallest size overflows the available space. */
  fits: boolean
}

/** Breaks a text into lines no wider than `maxWidth`, word by word. */
export function wrapText(
  text: string,
  fontSize: number,
  maxWidth: number,
  measure: Measure,
): string[] {
  const words = text.split(/\s+/).filter(Boolean)
  const lines: string[] = []
  let current = ''
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word
    if (current && measure(candidate, fontSize) > maxWidth) {
      lines.push(current)
      current = word
    } else {
      current = candidate
    }
  }
  if (current) lines.push(current)
  return lines
}

function layoutAt(request: FitRequest, fontSize: number, maxHeight: number): FitResult {
  const lines = wrapText(request.text, fontSize, request.width, request.measure)
  const lineHeight = fontSize * request.lineSpacing
  // The last line needs only the font size, not a full line pitch.
  const height = lines.length === 0 ? 0 : (lines.length - 1) * lineHeight + fontSize * 1.2
  const widest = Math.max(0, ...lines.map((line) => request.measure(line, fontSize)))
  const fits = height <= maxHeight && widest <= request.width * 1.02
  return { fontSize, lineHeight, lines, height, fits }
}

function largestFitting(request: FitRequest, minFontSize: number, maxHeight: number): FitResult {
  let fontSize = request.fontSize
  let result = layoutAt(request, fontSize, maxHeight)
  while (!result.fits && fontSize > minFontSize) {
    fontSize = Math.max(minFontSize, fontSize * 0.94)
    result = layoutAt(request, fontSize, maxHeight)
  }
  return result
}

/** Share of the original size the text may lose before it spills into the free space below. */
const GENTLE_SHRINK = 0.8

/**
 * Finds the font size for a paragraph. It first tries to stay inside the
 * original space, shrinking the text a little; if that is not enough, it uses
 * the free space below and shrinks further, down to the minimum.
 */
export function fitParagraph(request: FitRequest): FitResult {
  const inPlace = largestFitting(
    request,
    Math.max(request.minFontSize, request.fontSize * GENTLE_SHRINK),
    request.height,
  )
  if (inPlace.fits) return inPlace
  return largestFitting(request, request.minFontSize, request.height + request.extraHeight)
}

/** Sizes closer than this (as a share) are taken to be the same size of the original text. */
const SAME_SIZE = 0.18

/**
 * Groups text sizes that are close, and gives each the median of its group. The size read
 * from a photo varies a little from paragraph to paragraph for the same original size; without
 * this, two paragraphs of the same size would be rewritten at different sizes.
 */
export function harmonizeSizes(sizes: readonly number[]): number[] {
  const order = sizes.map((size, index) => ({ size, index })).sort((a, b) => a.size - b.size)
  const result = new Array<number>(sizes.length).fill(0)
  let group: { size: number; index: number }[] = []
  const flush = () => {
    const median = group[Math.floor(group.length / 2)]?.size ?? 0
    for (const entry of group) result[entry.index] = median
    group = []
  }
  for (const entry of order) {
    const first = group[0]
    if (first && entry.size > first.size * (1 + SAME_SIZE)) flush()
    group.push(entry)
  }
  flush()
  return result
}

/** Size of the body text of a page: the median size of its paragraphs. */
export function bodySize(sizes: readonly number[]): number {
  if (sizes.length === 0) return 0
  const sorted = [...sizes].sort((a, b) => a - b)
  return sorted[Math.floor(sorted.length / 2)] ?? 0
}

/**
 * Sizes read from a photo vary by a quarter or more for the same printed size (a crooked
 * line, a word with only tall letters). Paragraphs close enough to the body size are taken to
 * be body text, so the page is rewritten at one even size; long lines, which are almost never
 * headings, are given more leeway than short ones.
 */
export function snapToBody(
  sizes: readonly number[],
  wordCounts: readonly number[],
  body: number,
): number[] {
  if (body <= 0) return [...sizes]
  return sizes.map((size, index) => {
    const long = (wordCounts[index] ?? 0) >= 8
    const [low, high] = long ? [0.6, 1.6] : [0.7, 1.4]
    return size >= body * low && size <= body * high ? body : size
  })
}

/** Headings get the letter and word spacing of text at most this many times the body size. */
const SPACING_CAP = 1.5

/**
 * The font size that letter and word spacing (in em) are measured against. Spacing scaled with a
 * large heading pulls its letters far apart, which slows reading rather than helping it, so it
 * stops growing past 1.5 times the body text size.
 */
export function spacingBase(size: number, lineSize: number, bodyLineSize: number): number {
  if (bodyLineSize <= 0 || lineSize <= bodyLineSize * SPACING_CAP) return size
  return (size * bodyLineSize * SPACING_CAP) / lineSize
}
