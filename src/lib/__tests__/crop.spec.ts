import { describe, expect, it } from 'vitest'
import { clampCrop, cropPixels, MIN_CROP } from '../image'

describe('clampCrop', () => {
  it('keeps the crop inside the image', () => {
    expect(clampCrop({ x: 0.8, y: -0.2, width: 0.5, height: 0.5 })).toEqual({
      x: 0.5,
      y: 0,
      width: 0.5,
      height: 0.5,
    })
  })

  it('does not let the crop vanish', () => {
    expect(clampCrop({ x: 0.2, y: 0.2, width: 0, height: -1 })).toMatchObject({
      width: MIN_CROP,
      height: MIN_CROP,
    })
  })
})

describe('cropPixels', () => {
  it('converts fractions to whole pixels inside the image', () => {
    expect(
      cropPixels({ width: 1000, height: 500 }, { x: 0.25, y: 0.1, width: 0.5, height: 0.9 }),
    ).toEqual({
      x: 250,
      y: 50,
      width: 500,
      height: 450,
    })
  })
})
