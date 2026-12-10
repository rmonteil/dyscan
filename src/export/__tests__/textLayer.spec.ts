import { describe, expect, it } from 'vitest'
import type { OcrLine, PageLayout } from '@/ocr/layout'
import { invisibleTextOperators, textLines, winAnsiString } from '../textLayer'

const line = (text: string, y: number): OcrLine => ({
  text,
  box: { x0: 0, y0: y, x1: 100, y1: y + 10 },
  lineHeight: 10,
  confidence: 90,
  words: [],
})

const decode = (bytes: number[]) => String.fromCharCode(...bytes)

describe('textLines', () => {
  it('keeps recognised lines and shares a correction between the line boxes', () => {
    const layout: PageLayout = {
      source: 'tesseract',
      width: 100,
      height: 100,
      paragraphs: [
        { box: { x0: 0, y0: 0, x1: 100, y1: 10 }, lines: [line('Title', 0)] },
        {
          box: { x0: 0, y0: 20, x1: 100, y1: 40 },
          lines: [line('one tow', 20), line('three four', 30)],
          correctedText: 'one two three four',
        },
      ],
    }
    expect(textLines(layout).map((item) => [item.text, item.box.y0])).toEqual([
      ['Title', 0],
      ['one two', 20],
      ['three four', 30],
    ])
  })
})

describe('winAnsiString', () => {
  it('encodes French text and escapes parentheses', () => {
    expect(winAnsiString('é (œ) ’')).toEqual([
      0x28, 0xe9, 0x20, 0x5c, 0x28, 0x9c, 0x5c, 0x29, 0x20, 0x92, 0x29,
    ])
  })

  it('replaces characters the font cannot show', () => {
    expect(decode(winAnsiString('日本'))).toBe('(??)')
  })
})

describe('invisibleTextOperators', () => {
  it('draws nothing without text', () => {
    expect(invisibleTextOperators([], 1, 100)).toEqual([])
  })

  it('draws invisible text at the line position', () => {
    const operators = decode(
      invisibleTextOperators([{ text: 'Hi', box: { x0: 10, y0: 0, x1: 30, y1: 10 } }], 2, 100),
    )
    expect(operators).toContain('3 Tr')
    expect(operators).toContain('1 0 0 1 20 84 Tm (Hi) Tj')
  })
})
