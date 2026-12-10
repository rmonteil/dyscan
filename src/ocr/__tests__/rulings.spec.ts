import { describe, expect, it } from 'vitest'
import { eraseRulings, inkRows, paperLevel, whitenPaper } from '@/ocr/rulings'
import type { Pixels } from '@/render/pixels'

const PAPER = 230

function page(width: number, height: number): Pixels {
  const data = new Uint8ClampedArray(width * height * 4).fill(PAPER)
  return { data, width, height }
}

function paint(pixels: Pixels, x0: number, y0: number, x1: number, y1: number, level = 30) {
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const offset = (y * pixels.width + x) * 4
      pixels.data[offset] = level
      pixels.data[offset + 1] = level
      pixels.data[offset + 2] = level
    }
  }
}

function inkIn(pixels: Pixels, x0: number, y0: number, x1: number, y1: number): number {
  let count = 0
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      if ((pixels.data[(y * pixels.width + x) * 4] ?? 255) < 128) count++
    }
  }
  return count
}

describe('eraseRulings', () => {
  it('erases the borders of a table cell and keeps the letters inside', () => {
    const pixels = page(400, 800)
    // A cell from (50, 100) to (350, 180), 3px borders, very slightly crooked at the top.
    paint(pixels, 50, 100, 200, 103)
    paint(pixels, 200, 101, 353, 104)
    paint(pixels, 50, 177, 353, 180)
    paint(pixels, 50, 100, 53, 180)
    paint(pixels, 350, 100, 353, 180)
    // Letters: a tall stem ("l", 40px) and a round letter, clear of the borders.
    paint(pixels, 150, 120, 155, 160)
    paint(pixels, 170, 135, 190, 160)
    // A descender touching the bottom border ("g"): one end only, so it stays.
    paint(pixels, 230, 135, 235, 177)
    eraseRulings(pixels, paperLevel(pixels))
    expect(inkIn(pixels, 40, 95, 360, 106)).toBe(0)
    expect(inkIn(pixels, 60, 174, 220, 185)).toBe(0)
    expect(inkIn(pixels, 45, 108, 56, 172)).toBe(0)
    expect(inkIn(pixels, 347, 108, 358, 172)).toBe(0)
    expect(inkIn(pixels, 150, 120, 155, 160)).toBe(5 * 40)
    expect(inkIn(pixels, 170, 135, 190, 160)).toBe(20 * 25)
    expect(inkIn(pixels, 230, 135, 235, 170)).toBe(5 * 35)
  })

  it('keeps a page without rulings as it is', () => {
    const pixels = page(200, 100)
    paint(pixels, 20, 40, 30, 60)
    paint(pixels, 40, 40, 60, 60)
    const before = pixels.data.slice()
    eraseRulings(pixels)
    expect(pixels.data).toEqual(before)
  })
})

describe('whitenPaper', () => {
  it('whitens text showing through from the back, and keeps the ink', () => {
    const pixels = page(100, 50)
    paint(pixels, 10, 10, 30, 30, 212)
    paint(pixels, 60, 10, 80, 30, 40)
    whitenPaper(pixels)
    expect(pixels.data[(20 * 100 + 20) * 4]).toBe(255)
    expect(pixels.data[(20 * 100 + 70) * 4]).toBe(40)
    expect(pixels.data[0]).toBe(255)
  })
})

describe('inkRows', () => {
  it('narrows a word box to its letters, with its accents', () => {
    const pixels = page(200, 200)
    paint(pixels, 20, 40, 60, 45) // A speck of border, far above.
    paint(pixels, 20, 100, 60, 130) // Letters.
    paint(pixels, 30, 92, 40, 96) // An accent, close above.
    expect(inkRows(pixels, { x0: 10, y0: 30, x1: 70, y1: 140 }, PAPER)).toEqual({
      y0: 92,
      y1: 130,
    })
  })
})

describe('inkRows on a crooked title', () => {
  it('leaves out a border running across the word just above it', () => {
    const pixels = page(200, 300)
    paint(pixels, 20, 200, 170, 260) // Capitals.
    paint(pixels, 15, 184, 175, 190) // A border close above, across the whole word.
    paint(pixels, 60, 178, 70, 181) // A speck just above it.
    expect(inkRows(pixels, { x0: 10, y0: 150, x1: 180, y1: 270 }, PAPER)).toEqual({
      y0: 200,
      y1: 260,
    })
  })
})
