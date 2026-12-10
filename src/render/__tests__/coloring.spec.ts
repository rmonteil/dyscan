import { describe, expect, it } from 'vitest'
import { colorSegments, syllables } from '@/render/coloring'

describe('syllables', () => {
  it('splits French words with the school rules', () => {
    expect(syllables('cabane')).toEqual(['ca', 'ba', 'ne'])
    expect(syllables('partir')).toEqual(['par', 'tir'])
    expect(syllables('table')).toEqual(['ta', 'ble'])
    expect(syllables('acheter')).toEqual(['a', 'che', 'ter'])
    expect(syllables('soleil')).toEqual(['so', 'leil'])
    expect(syllables('chocolat')).toEqual(['cho', 'co', 'lat'])
    expect(syllables('quatre')).toEqual(['qua', 'tre'])
    expect(syllables('eau')).toEqual(['eau'])
    expect(syllables('circule')).toEqual(['cir', 'cu', 'le'])
  })
})

describe('colorSegments', () => {
  it('leaves the text alone without colouring', () => {
    expect(colorSegments('le bébé', 'none')).toEqual([{ text: 'le bébé', tone: null }])
  })

  it('alternates words, keeping spaces in the normal colour', () => {
    expect(colorSegments('le chat dort', 'words')).toEqual([
      { text: 'le', tone: 0 },
      { text: ' ', tone: null },
      { text: 'chat', tone: 1 },
      { text: ' ', tone: null },
      { text: 'dort', tone: 0 },
    ])
  })

  it('colours b, d, p and q', () => {
    const segments = colorSegments('bad', 'letters')
    expect(segments).toEqual([
      { text: 'b', tone: 0 },
      { text: 'a', tone: null },
      { text: 'd', tone: 1 },
    ])
  })

  it('alternates syllables and keeps the text whole', () => {
    const segments = colorSegments('la cabane.', 'syllables')
    expect(segments.map((segment) => segment.text).join('')).toBe('la cabane.')
    expect(segments.filter((segment) => segment.tone !== null).map((s) => s.text)).toEqual([
      'la',
      'ca',
      'ba',
      'ne',
    ])
  })
})
