import { describe, expect, it } from 'vitest'
import {
  estimateLineHeight,
  isRewritten,
  splitLine,
  groupLinesIntoParagraphs,
  layoutText,
  unionBox,
  type OcrLine,
} from '@/ocr/layout'

function line(text: string, y0: number, height: number, x0 = 50, x1 = 500): OcrLine {
  return {
    text,
    box: { x0, x1, y0, y1: y0 + height },
    lineHeight: height,
    confidence: 95,
    words: [],
  }
}

describe('unionBox', () => {
  it('covers every box', () => {
    expect(
      unionBox([
        { x0: 10, y0: 20, x1: 30, y1: 40 },
        { x0: 5, y0: 25, x1: 50, y1: 35 },
      ]),
    ).toEqual({ x0: 5, y0: 20, x1: 50, y1: 40 })
  })
})

describe('groupLinesIntoParagraphs', () => {
  it('keeps evenly spaced lines of the same size together', () => {
    const paragraphs = groupLinesIntoParagraphs([line('a', 100, 20), line('b', 126, 20)])
    expect(paragraphs).toHaveLength(1)
    expect(paragraphs[0]?.box).toEqual({ x0: 50, x1: 500, y0: 100, y1: 146 })
  })

  it('separates a heading from body text', () => {
    const paragraphs = groupLinesIntoParagraphs([line('Title', 50, 40), line('body', 100, 20)])
    expect(paragraphs.map((p) => p.lines.map((l) => l.text))).toEqual([['Title'], ['body']])
  })

  it('splits on a large vertical gap', () => {
    const paragraphs = groupLinesIntoParagraphs([line('a', 100, 20), line('b', 200, 20)])
    expect(paragraphs).toHaveLength(2)
  })

  it('keeps interleaved columns apart', () => {
    const paragraphs = groupLinesIntoParagraphs([
      line('left 1', 100, 20, 50, 300),
      line('right 1', 100, 20, 350, 600),
      line('left 2', 126, 20, 50, 300),
      line('right 2', 126, 20, 350, 600),
    ])
    expect(paragraphs.map((p) => p.lines.map((l) => l.text))).toEqual([
      ['left 1', 'left 2'],
      ['right 1', 'right 2'],
    ])
  })
})

describe('layoutText', () => {
  it('joins lines with spaces and paragraphs with blank lines', () => {
    const paragraphs = groupLinesIntoParagraphs([
      line('Title', 50, 40),
      line('first', 100, 20),
      line('second', 126, 20),
    ])
    expect(layoutText({ source: 'tesseract', width: 600, height: 800, paragraphs })).toBe(
      'Title\n\nfirst second',
    )
  })
})

describe('estimateLineHeight', () => {
  it('follows the x-height of the shortest word', () => {
    // Body text at about 19px: short words are 9px tall, others 13 to 17px.
    const body = [16, 11, 13, 13, 11, 13, 9, 9, 13, 13, 11, 9, 13, 17]
    expect(estimateLineHeight(body, 17)).toBeCloseTo(19, 0)
    // A 30px title without descenders.
    expect(estimateLineHeight([20, 21, 14, 14], 21)).toBeCloseTo(29, 0)
    // The same body size on a line with a single short word.
    expect(estimateLineHeight([13, 17, 16, 13, 13, 9, 13], 17)).toBeCloseTo(19, 0)
  })

  it('ignores punctuation and falls back to the box height for short lines', () => {
    expect(estimateLineHeight([3, 13, 13], 17)).toBe(17)
    expect(estimateLineHeight([13], 17)).toBe(17)
  })
})

describe('splitLine', () => {
  const word = (text: string, x0: number, x1: number, confidence = 90) => ({
    text,
    box: { x0, y0: 100, x1, y1: 117 },
    confidence,
  })
  const ocrLine = (words: ReturnType<typeof word>[]): OcrLine => ({
    text: words.map((item) => item.text).join(' '),
    box: unionBox(words.map((item) => item.box)),
    lineHeight: 19,
    confidence: 80,
    words,
  })

  it('splits table cells and columns at wide gaps', () => {
    const parts = splitLine(
      ocrLine([word('janvier', 50, 120), word('pouvoir', 300, 370), word('propre', 550, 610)]),
    )
    expect(parts.map((part) => [part.text, part.box.x0, part.box.x1])).toEqual([
      ['janvier', 50, 120],
      ['pouvoir', 300, 370],
      ['propre', 550, 610],
    ])
  })

  it('keeps ordinary word spacing together', () => {
    const parts = splitLine(ocrLine([word('Les', 50, 80), word('enfants', 88, 160)]))
    expect(parts.map((part) => part.text)).toEqual(['Les enfants'])
  })

  it('leaves dotted lines and unsure noise on the page', () => {
    const parts = splitLine(
      ocrLine([
        word('Prénom', 50, 120),
        word('……………', 125, 300),
        word('EERE', 305, 350, 12),
        word('Date', 360, 400),
      ]),
    )
    expect(parts.map((part) => part.text)).toEqual(['Prénom', 'Date'])
    expect(parts[0]?.confidence).toBe(90)
  })
})

describe('isRewritten', () => {
  const paragraph = (text: string, confidence = 90) => ({
    box: { x0: 0, y0: 0, x1: 10, y1: 10 },
    lines: [{ ...line(text, 0, 10), confidence }],
  })

  it('rewrites confident text', () => {
    expect(isRewritten(paragraph('Le chat dort'))).toBe(true)
    expect(isRewritten(paragraph('3'))).toBe(true)
  })

  it('leaves unsure text, stray marks and ignored paragraphs alone', () => {
    expect(isRewritten(paragraph('Le chat dort', 30))).toBe(false)
    expect(isRewritten(paragraph('| / ©'))).toBe(false)
    expect(isRewritten({ ...paragraph('Le chat dort'), ignored: true })).toBe(false)
  })

  it('always rewrites what the reader corrected', () => {
    expect(isRewritten({ ...paragraph('| /', 10), correctedText: 'Le chat' })).toBe(true)
  })
})
