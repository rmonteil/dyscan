import { describe, expect, it } from 'vitest'
import {
  detectSheet,
  estimateSkew,
  flattenedSize,
  homography,
  otsuThreshold,
  project,
  warpQuad,
} from '@/lib/geometry'

function canvas(width: number, height: number, level: number) {
  const data = new Uint8ClampedArray(width * height * 4)
  for (let offset = 0; offset < data.length; offset += 4)
    data.set([level, level, level, 255], offset)
  return { data, width, height }
}

function paint(pixels: ReturnType<typeof canvas>, x: number, y: number, level: number): void {
  if (x < 0 || y < 0 || x >= pixels.width || y >= pixels.height) return
  pixels.data.set([level, level, level, 255], (Math.round(y) * pixels.width + Math.round(x)) * 4)
}

describe('homography', () => {
  it('maps the four points onto their targets', () => {
    const from = [
      { x: 0, y: 0 },
      { x: 100, y: 0 },
      { x: 100, y: 50 },
      { x: 0, y: 50 },
    ]
    const to = [
      { x: 10, y: 5 },
      { x: 90, y: 12 },
      { x: 95, y: 70 },
      { x: 3, y: 60 },
    ]
    const h = homography(from, to)
    expect(h).not.toBeNull()
    if (!h) return
    from.forEach((point, index) => {
      const mapped = project(h, point.x, point.y)
      expect(mapped.x).toBeCloseTo(to[index]?.x ?? 0, 6)
      expect(mapped.y).toBeCloseTo(to[index]?.y ?? 0, 6)
    })
  })
})

describe('warpQuad', () => {
  it('keeps the whole image when the corners are the image corners', () => {
    const source = canvas(8, 6, 0)
    paint(source, 2, 3, 200)
    const out = warpQuad(
      source,
      [
        { x: 0, y: 0 },
        { x: 1, y: 0 },
        { x: 1, y: 1 },
        { x: 0, y: 1 },
      ],
      { width: 8, height: 6 },
    )
    expect(out?.data[(3 * 8 + 2) * 4]).toBe(200)
  })

  it('sizes the flattened sheet from its longest edges', () => {
    expect(
      flattenedSize(
        [
          { x: 0.1, y: 0.1 },
          { x: 0.9, y: 0.1 },
          { x: 0.8, y: 0.9 },
          { x: 0.2, y: 0.9 },
        ],
        { width: 100, height: 100 },
        1000,
      ),
    ).toEqual({ width: 80, height: 81 })
  })
})

describe('otsuThreshold', () => {
  it('separates two groups of levels', () => {
    const threshold = otsuThreshold([20, 22, 25, 30, 200, 210, 220, 230])
    expect(threshold).toBeGreaterThanOrEqual(30)
    expect(threshold).toBeLessThan(200)
  })
})

describe('detectSheet', () => {
  it('finds a light sheet on a dark table', () => {
    const pixels = canvas(100, 100, 40)
    // A slanted quadrilateral of paper.
    for (let y = 15; y < 90; y++) {
      const left = 20 - (y - 15) * 0.1
      const right = 80 + (y - 15) * 0.05
      for (let x = Math.ceil(left); x < right; x++) paint(pixels, x, y, 230)
    }
    const quad = detectSheet(pixels)
    expect(quad).not.toBeNull()
    expect(quad?.[0].x).toBeCloseTo(0.2, 1)
    expect(quad?.[0].y).toBeCloseTo(0.15, 1)
    expect(quad?.[2].y).toBeCloseTo(0.9, 1)
  })

  it('finds nothing on a page with no background', () => {
    expect(detectSheet(canvas(50, 50, 240))).toBeNull()
  })
})

describe('estimateSkew', () => {
  it('finds the slant of text lines', () => {
    const pixels = canvas(200, 200, 245)
    const slope = Math.tan((3 * Math.PI) / 180)
    for (let line = 0; line < 8; line++) {
      for (let x = 20; x < 180; x++) {
        if (x % 7 === 0) continue
        const y = 30 + line * 18 + x * slope
        paint(pixels, x, y, 20)
        paint(pixels, x, y + 1, 20)
      }
    }
    expect(estimateSkew(pixels)).toBeCloseTo(3, 0)
  })

  it('says 0 for straight lines', () => {
    const pixels = canvas(200, 200, 245)
    for (let line = 0; line < 8; line++) {
      for (let x = 20; x < 180; x++) paint(pixels, x, 30 + line * 18, 20)
    }
    expect(estimateSkew(pixels)).toBe(0)
  })
})
