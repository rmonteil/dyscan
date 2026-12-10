import { describe, expect, it } from 'vitest'
import { fitParagraph, wrapText, type Measure } from '@/render/textFit'

/** Every character is 0.5 em wide. */
const measure: Measure = (text, fontSize) => text.length * fontSize * 0.5

describe('wrapText', () => {
  it('breaks between words to stay within the width', () => {
    expect(wrapText('aaa bbb ccc', 10, 40, measure)).toEqual(['aaa bbb', 'ccc'])
  })

  it('keeps a single long word on its own line', () => {
    expect(wrapText('extraordinary', 10, 20, measure)).toEqual(['extraordinary'])
  })
})

describe('fitParagraph', () => {
  const base = {
    text: 'one two three four five six',
    width: 100,
    height: 40,
    extraHeight: 0,
    fontSize: 20,
    minFontSize: 8,
    lineSpacing: 1.5,
    measure,
  }

  it('keeps the original size when the text fits', () => {
    const result = fitParagraph({ ...base, text: 'one two', height: 30 })
    expect(result).toMatchObject({ fontSize: 20, lines: ['one two'], fits: true })
  })

  it('shrinks the text until it fits', () => {
    const result = fitParagraph(base)
    expect(result.fits).toBe(true)
    expect(result.fontSize).toBeLessThan(20)
    expect(result.height).toBeLessThanOrEqual(40)
  })

  it('uses the free space below rather than shrinking a lot', () => {
    const result = fitParagraph({ ...base, extraHeight: 200 })
    expect(result.fontSize).toBe(20)
    expect(result.fits).toBe(true)
    expect(result.height).toBeGreaterThan(40)
  })

  it('prefers a slightly smaller size that stays in place', () => {
    // At 20px the text needs two lines; at about 16.6px it fits on one line of the original height.
    const result = fitParagraph({ ...base, text: 'one two thre', height: 25, extraHeight: 200 })
    expect(result.fits).toBe(true)
    expect(result.height).toBeLessThanOrEqual(25)
    expect(result.fontSize).toBeGreaterThanOrEqual(16)
  })

  it('stops at the minimum size and reports the overflow', () => {
    const result = fitParagraph({ ...base, height: 5, minFontSize: 12 })
    expect(result.fontSize).toBe(12)
    expect(result.fits).toBe(false)
  })
})
