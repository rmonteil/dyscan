import { describe, expect, it } from 'vitest'
import { applyPageFilters, cleanPaper, hasFilters } from '@/render/pageFilters'

function solid(width: number, height: number, rgb: [number, number, number]) {
  const data = new Uint8ClampedArray(width * height * 4)
  for (let offset = 0; offset < data.length; offset += 4) {
    data.set([...rgb, 255], offset)
  }
  return { data, width, height }
}

const none = { brightness: 0, contrast: 0, grayscale: false, darkPage: false, tint: null }

describe('applyPageFilters', () => {
  it('leaves the page alone without filters', () => {
    const pixels = solid(2, 2, [10, 120, 200])
    expect(hasFilters(none)).toBe(false)
    applyPageFilters(pixels, none)
    expect(Array.from(pixels.data.slice(0, 3))).toEqual([10, 120, 200])
  })

  it('turns colours into grey levels', () => {
    const pixels = solid(1, 1, [200, 100, 50])
    applyPageFilters(pixels, { ...none, grayscale: true })
    const [r, g, b] = pixels.data
    expect(r).toBe(g)
    expect(g).toBe(b)
  })

  it('tints white paper towards the overlay colour', () => {
    const pixels = solid(1, 1, [255, 255, 255])
    applyPageFilters(pixels, { ...none, tint: [170, 210, 255] })
    expect(pixels.data[2]).toBe(255)
    expect(pixels.data[0]).toBeLessThan(255)
  })

  it('turns white paper dark and black ink light on a dark page', () => {
    const paper = solid(1, 1, [255, 255, 255])
    applyPageFilters(paper, { ...none, darkPage: true })
    expect(Array.from(paper.data.slice(0, 3))).toEqual([31, 35, 48])
    const ink = solid(1, 1, [0, 0, 0])
    applyPageFilters(ink, { ...none, darkPage: true })
    expect(Array.from(ink.data.slice(0, 3))).toEqual([237, 230, 214])
  })

  it('lightens and strengthens contrast', () => {
    const pixels = solid(1, 1, [100, 100, 100])
    applyPageFilters(pixels, { ...none, brightness: 0.2 })
    expect(pixels.data[0]).toBeGreaterThan(100)
    const dark = solid(1, 1, [60, 60, 60])
    applyPageFilters(dark, { ...none, contrast: 0.3 })
    expect(dark.data[0]).toBeLessThan(60)
  })
})

describe('cleanPaper', () => {
  it('evens out a shadow on the paper and keeps the ink dark', () => {
    const width = 96
    const height = 96
    const pixels = solid(width, height, [235, 225, 200])
    // A shadow over the left half, and a line of ink in it.
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width / 2; x++) pixels.data.set([150, 143, 128], (y * width + x) * 4)
    }
    for (let x = 10; x < 30; x++) pixels.data.set([40, 38, 34], (48 * width + x) * 4)
    cleanPaper(pixels)
    const at = (x: number, y: number) => pixels.data[(y * width + x) * 4] ?? 0
    expect(at(5, 5)).toBeGreaterThan(230)
    expect(at(90, 90)).toBeGreaterThan(245)
    expect(at(20, 48)).toBeLessThan(110)
  })
})
