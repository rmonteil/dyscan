import { describe, expect, it } from 'vitest'
import {
  Histogram,
  dilate,
  fillMasked,
  inkMask,
  medianColor,
  percentile,
  type Pixels,
} from '@/render/pixels'

function page(width: number, height: number, paper: number): Pixels {
  const data = new Uint8ClampedArray(width * height * 4)
  for (let i = 0; i < width * height; i++) {
    data.set([paper, paper, paper, 255], i * 4)
  }
  return { data, width, height }
}

function paint(pixels: Pixels, x: number, y: number, value: number): void {
  pixels.data.set([value, value, value, 255], (y * pixels.width + x) * 4)
}

describe('percentile', () => {
  it('returns values at the requested rank', () => {
    expect(percentile([5, 1, 3, 2, 4], 0.5)).toBe(3)
    expect(percentile([5, 1, 3, 2, 4], 0)).toBe(1)
    expect(percentile([], 0.5)).toBe(0)
  })
})

describe('Histogram', () => {
  it('gives the same percentiles as sorting', () => {
    const values = Array.from({ length: 997 }, (_, index) => (index * 37) % 256)
    const histogram = new Histogram()
    for (const value of values) histogram.add(value)
    for (const share of [0, 0.02, 0.05, 1 / 3, 0.5, 0.95, 0.98, 1]) {
      expect(histogram.percentile(share)).toBe(percentile(values, share))
    }
    expect(new Histogram().percentile(0.5)).toBe(0)
  })
})

describe('inkMask', () => {
  it('marks dark strokes on light paper', () => {
    const pixels = page(10, 4, 230)
    for (let x = 2; x < 5; x++) paint(pixels, x, 1, 20)
    const mask = inkMask(pixels, [{ x: 0, y: 0, width: 10, height: 4 }])
    expect(Array.from(mask.slice(10, 20))).toEqual([0, 0, 1, 1, 1, 0, 0, 0, 0, 0])
    expect(mask.reduce((a, b) => a + b, 0)).toBe(3)
  })

  it('marks light text on a dark background', () => {
    const pixels = page(10, 4, 30)
    for (let x = 3; x < 7; x++) paint(pixels, x, 2, 240)
    const mask = inkMask(pixels, [{ x: 0, y: 0, width: 10, height: 4 }])
    expect(mask[2 * 10 + 4]).toBe(1)
    expect(mask.reduce((a, b) => a + b, 0)).toBe(4)
  })

  it('ignores flat areas', () => {
    const mask = inkMask(page(6, 6, 200), [{ x: 0, y: 0, width: 6, height: 6 }])
    expect(mask.every((value) => value === 0)).toBe(true)
  })
})

describe('dilate', () => {
  it('grows a point into a square', () => {
    const mask = new Uint8Array(25)
    mask[12] = 1
    const grown = dilate(mask, 5, 5, 1)
    expect(grown.reduce((a, b) => a + b, 0)).toBe(9)
  })
})

describe('fillMasked', () => {
  it('replaces the masked pixels with the surrounding paper colour', () => {
    const pixels = page(8, 8, 210)
    paint(pixels, 3, 3, 10)
    paint(pixels, 4, 3, 10)
    const mask = new Uint8Array(64)
    mask[3 * 8 + 3] = 1
    mask[3 * 8 + 4] = 1
    fillMasked(pixels, mask)
    expect(pixels.data[(3 * 8 + 3) * 4]).toBe(210)
    expect(pixels.data[(3 * 8 + 4) * 4]).toBe(210)
  })
})

describe('medianColor', () => {
  it('measures the ink and the paper separately', () => {
    const pixels = page(4, 1, 200)
    paint(pixels, 0, 0, 10)
    const mask = new Uint8Array([1, 0, 0, 0])
    expect(medianColor(pixels, mask, true)).toEqual([10, 10, 10])
    expect(medianColor(pixels, mask, false)).toEqual([200, 200, 200])
  })
})
