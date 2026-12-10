import { describe, expect, it } from 'vitest'
import {
  BUILT_IN_PRESET_IDS,
  BUILT_IN_PRESETS,
  matchesPreset,
  parsePresets,
  presetOf,
} from '@/render/presets'
import { shiftY } from '@/render/renderPage'
import { DEFAULT_SETTINGS, parseSettings } from '@/render/settings'

describe('built-in presets', () => {
  it('only hold values the settings accept', () => {
    for (const id of BUILT_IN_PRESET_IDS) {
      const preset = BUILT_IN_PRESETS[id]
      expect(presetOf(parseSettings(preset))).toEqual(preset)
    }
  })

  it('start from the comfort preset', () => {
    expect(matchesPreset(DEFAULT_SETTINGS, BUILT_IN_PRESETS.comfort)).toBe(true)
    expect(matchesPreset(DEFAULT_SETTINGS, BUILT_IN_PRESETS.spaced)).toBe(false)
  })

  it('leave the page growth to the reader', () => {
    const settings = { ...DEFAULT_SETTINGS, keepTextSize: false }
    expect(matchesPreset(settings, BUILT_IN_PRESETS.comfort)).toBe(true)
  })
})

describe('parsePresets', () => {
  it('keeps valid presets and drops broken ones', () => {
    const presets = parsePresets([
      { id: 'a', name: '  Homework ', settings: { font: 'lexend', letterSpacing: 9 } },
      { id: 'b', name: '' },
      'nonsense',
    ])
    expect(presets).toHaveLength(1)
    expect(presets[0]?.name).toBe('Homework')
    expect(presets[0]?.settings.font).toBe('lexend')
    expect(presets[0]?.settings.letterSpacing).toBe(DEFAULT_SETTINGS.letterSpacing)
    expect(parsePresets(null)).toEqual([])
  })
})

describe('shiftY', () => {
  it('moves rows down by the space added above them', () => {
    const insertions = [
      { y: 100, height: 20 },
      { y: 300, height: 5 },
    ]
    expect(shiftY(50, insertions)).toBe(50)
    expect(shiftY(100, insertions)).toBe(120)
    expect(shiftY(299, insertions)).toBe(319)
    expect(shiftY(400, insertions)).toBe(425)
  })
})
