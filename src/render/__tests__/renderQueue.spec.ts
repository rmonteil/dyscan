import { describe, expect, it } from 'vitest'
import { cachedPage, rememberPage, renderTurn } from '@/render/renderQueue'
import type { RenderedPage } from '@/render/renderPage'

describe('renderTurn', () => {
  it('draws one page at a time, those on screen first', async () => {
    const order: string[] = []
    const first = await renderTurn(() => false)
    const later = [
      renderTurn(() => false).then((done) => {
        order.push('hidden')
        done()
      }),
      renderTurn(() => true).then((done) => {
        order.push('visible')
        done()
      }),
    ]
    await Promise.resolve()
    expect(order).toEqual([])
    first()
    await Promise.all(later)
    expect(order).toEqual(['visible', 'hidden'])
  })
})

describe('page cache', () => {
  it('keeps drawn pages by image and key', () => {
    const image = new Blob(['page'])
    const drawn: RenderedPage = {
      image: new Blob(),
      overflowing: 0,
      width: 1,
      height: 1,
      insertions: [],
    }
    rememberPage(image, 'a', drawn)
    expect(cachedPage(image, 'a')).toBe(drawn)
    expect(cachedPage(image, 'b')).toBeUndefined()
    expect(cachedPage(new Blob(['page']), 'a')).toBeUndefined()
  })
})
