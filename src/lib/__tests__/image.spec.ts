import { describe, expect, it } from 'vitest'
import { fitWithin, isPdf, isSupportedImage, rotatedSize } from '@/lib/image'

describe('fitWithin', () => {
  it('keeps small images unchanged', () => {
    expect(fitWithin({ width: 800, height: 600 }, 1000)).toEqual({ width: 800, height: 600 })
  })

  it('scales the longest side down and keeps the ratio', () => {
    expect(fitWithin({ width: 4000, height: 3000 }, 2000)).toEqual({ width: 2000, height: 1500 })
    expect(fitWithin({ width: 3000, height: 6000 }, 2000)).toEqual({ width: 1000, height: 2000 })
  })
})

describe('rotatedSize', () => {
  it('swaps width and height for quarter turns only', () => {
    const size = { width: 300, height: 200 }
    expect(rotatedSize(size, 90)).toEqual({ width: 200, height: 300 })
    expect(rotatedSize(size, 180)).toEqual(size)
    expect(rotatedSize(size, 270)).toEqual({ width: 200, height: 300 })
  })
})

describe('file type checks', () => {
  it('recognises images and PDFs', () => {
    expect(isSupportedImage(new Blob([], { type: 'image/jpeg' }))).toBe(true)
    expect(isSupportedImage(new Blob([], { type: 'text/plain' }))).toBe(false)
    expect(isPdf(new Blob([], { type: 'application/pdf' }))).toBe(true)
  })
})
