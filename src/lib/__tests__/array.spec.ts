import { describe, expect, it } from 'vitest'
import { moveItem } from '@/lib/array'

describe('moveItem', () => {
  it('moves an item forward and backward', () => {
    expect(moveItem(['a', 'b', 'c'], 0, 2)).toEqual(['b', 'c', 'a'])
    expect(moveItem(['a', 'b', 'c'], 2, 0)).toEqual(['c', 'a', 'b'])
  })

  it('clamps the target and ignores an unknown index', () => {
    expect(moveItem(['a', 'b'], 1, 5)).toEqual(['a', 'b'])
    expect(moveItem(['a', 'b'], 0, -3)).toEqual(['a', 'b'])
    expect(moveItem(['a', 'b'], 4, 0)).toEqual(['a', 'b'])
  })

  it('does not change the original array', () => {
    const items = ['a', 'b']
    moveItem(items, 0, 1)
    expect(items).toEqual(['a', 'b'])
  })
})
