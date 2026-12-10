import { describe, expect, it } from 'vitest'
import { freeColumns } from '@/render/pixels'
import { bodySize, snapToBody } from '@/render/textFit'

describe('snapToBody', () => {
  it('writes body text read at slightly different sizes at one size, and keeps the title', () => {
    // A worksheet photo: labels, table words and sentences printed at one size, a title.
    const sizes = [110, 54, 57, 50, 65, 56, 70, 52, 62, 74, 83]
    const words = [6, 9, 1, 1, 1, 2, 1, 1, 7, 10, 13]
    const body = bodySize(sizes)
    expect(body).toBe(62)
    const snapped = snapToBody(sizes, words, body)
    expect(snapped[0]).toBe(110)
    expect(new Set(snapped.slice(1)).size).toBe(1)
  })

  it('keeps a real heading apart', () => {
    expect(snapToBody([34, 22, 22], [3, 12, 14], 22)).toEqual([34, 22, 22])
  })
})

describe('freeColumns', () => {
  const strip = (inkAt: number[], faintAt: number[] = []) => {
    const width = 50
    const height = 4
    const data = new Uint8ClampedArray(width * height * 4).fill(230)
    for (let y = 0; y < height; y++) {
      for (const [columns, level] of [
        [inkAt, 30],
        [faintAt, 210],
      ] as const) {
        for (const x of columns) data.fill(level, (y * width + x) * 4, (y * width + x) * 4 + 3)
      }
    }
    return { data, width, height }
  }

  it('counts the paper before a border, from either side', () => {
    expect(freeColumns(strip([20, 21]))).toBe(20)
    expect(freeColumns(strip([20, 21]), true)).toBe(28)
    expect(freeColumns(strip([]))).toBe(50)
  })

  it('does not stop at text showing through from the back', () => {
    expect(freeColumns(strip([40], [10, 11, 12]))).toBe(40)
  })
})
