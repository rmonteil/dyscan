import { describe, expect, it } from 'vitest'
import { groupLinesIntoParagraphs, layoutText, unionBox, type OcrLine } from '@/ocr/layout'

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
