import { beforeEach, describe, expect, it } from 'vitest'
import { nextTick } from 'vue'
import { storedChoice } from '../storedRef'

describe('storedChoice', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('starts from the default, then remembers the choice', async () => {
    const zoom = storedChoice('test.zoom', [1, 2, 3] as const, 1)
    expect(zoom.value).toBe(1)
    zoom.value = 2
    await nextTick()
    expect(storedChoice('test.zoom', [1, 2, 3] as const, 1).value).toBe(2)
  })

  it('ignores a saved value that is not one of the choices', () => {
    localStorage.setItem('test.zoom', '7')
    expect(storedChoice('test.zoom', [1, 2, 3] as const, 1).value).toBe(1)
    localStorage.setItem('test.zoom', '{oops')
    expect(storedChoice('test.zoom', [1, 2, 3] as const, 1).value).toBe(1)
  })
})
