import type { OcrLine, OcrWord } from './layout'

/** A run of text placed on the page image: `x` and `baseline` in pixels, top-left origin. */
export interface PositionedText {
  text: string
  x: number
  baseline: number
  width: number
  fontSize: number
}

/** Share of the font size taken by ascenders and descenders, for typical Latin fonts. */
const ASCENT = 0.8
const DESCENT = 0.2

function splitWords(item: PositionedText): OcrWord[] {
  const words: OcrWord[] = []
  const charWidth = item.width / Math.max(1, item.text.length)
  const pattern = /\S+/g
  let match: RegExpExecArray | null
  while ((match = pattern.exec(item.text)) !== null) {
    const x0 = item.x + match.index * charWidth
    words.push({
      text: match[0],
      confidence: 100,
      box: {
        x0,
        x1: x0 + match[0].length * charWidth,
        y0: item.baseline - item.fontSize * ASCENT,
        y1: item.baseline + item.fontSize * DESCENT,
      },
    })
  }
  return words
}

/**
 * Builds text lines from positioned runs (a PDF text layer): runs on the same
 * baseline with a similar size join one line, ordered left to right.
 */
export function linesFromTextItems(items: readonly PositionedText[]): OcrLine[] {
  const runs = items
    .filter((item) => item.text.trim().length > 0 && item.fontSize > 0)
    .sort((a, b) => a.baseline - b.baseline || a.x - b.x)

  const groups: PositionedText[][] = []
  for (const run of runs) {
    const group = groups.at(-1)
    const first = group?.[0]
    const sameLine =
      first !== undefined &&
      Math.abs(run.baseline - first.baseline) < Math.min(run.fontSize, first.fontSize) * 0.5
    if (group && sameLine) group.push(run)
    else groups.push([run])
  }
  // Runs far apart on the same baseline belong to different columns.
  const lines = groups.flatMap((group) => {
    group.sort((a, b) => a.x - b.x)
    const split: PositionedText[][] = []
    for (const run of group) {
      const current = split.at(-1)
      const previous = current?.at(-1)
      const farApart =
        previous !== undefined && run.x - (previous.x + previous.width) > run.fontSize * 2.5
      if (current && !farApart) current.push(run)
      else split.push([run])
    }
    return split
  })

  return lines.map((group) => {
    const words = group.flatMap(splitWords)
    const text = group.reduce((acc, run, index) => {
      const previous = group[index - 1]
      if (!previous) return run.text.trim()
      const gap = run.x - (previous.x + previous.width)
      const needsSpace = gap > run.fontSize * 0.15 && !acc.endsWith(' ')
      return `${acc}${needsSpace ? ' ' : ''}${run.text}`.replace(/\s+/g, ' ')
    }, '')
    const fontSize = Math.max(...group.map((run) => run.fontSize))
    const box = {
      x0: Math.min(...words.map((word) => word.box.x0)),
      x1: Math.max(...words.map((word) => word.box.x1)),
      y0: Math.min(...words.map((word) => word.box.y0)),
      y1: Math.max(...words.map((word) => word.box.y1)),
    }
    return { text: text.trim(), box, lineHeight: fontSize, confidence: 100, words }
  })
}
