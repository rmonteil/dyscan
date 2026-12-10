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
