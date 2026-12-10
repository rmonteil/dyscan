import { describe, expect, it } from 'vitest'
import { linesFromTextItems } from '@/ocr/textItems'

describe('linesFromTextItems', () => {
  it('joins runs on the same baseline, left to right', () => {
    const lines = linesFromTextItems([
      { text: 'world', x: 160, baseline: 100, width: 50, fontSize: 20 },
      { text: 'Hello', x: 100, baseline: 101, width: 50, fontSize: 20 },
      { text: 'Next line', x: 100, baseline: 130, width: 90, fontSize: 20 },
    ])
    expect(lines.map((line) => line.text)).toEqual(['Hello world', 'Next line'])
  })

  it('keeps columns that share a baseline apart', () => {
    const lines = linesFromTextItems([
      { text: 'left column', x: 50, baseline: 100, width: 200, fontSize: 20 },
      { text: 'right column', x: 400, baseline: 100, width: 200, fontSize: 20 },
    ])
    expect(lines.map((line) => line.text)).toEqual(['left column', 'right column'])
  })

  it('places words using the run width', () => {
    const [line] = linesFromTextItems([
      { text: 'ab cd', x: 0, baseline: 50, width: 50, fontSize: 10 },
    ])
    expect(line?.words.map((word) => [word.text, word.box.x0, word.box.x1])).toEqual([
      ['ab', 0, 20],
      ['cd', 30, 50],
    ])
    expect(line?.box.y0).toBe(42)
    expect(line?.box.y1).toBe(52)
  })

  it('ignores empty runs', () => {
    expect(linesFromTextItems([{ text: '  ', x: 0, baseline: 0, width: 5, fontSize: 10 }])).toEqual(
      [],
    )
  })
})
