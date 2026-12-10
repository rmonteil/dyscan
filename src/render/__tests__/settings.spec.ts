import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS, parseSettings } from '@/render/settings'

describe('parseSettings', () => {
  it('falls back to the defaults for missing or invalid data', () => {
    expect(parseSettings(null)).toEqual(DEFAULT_SETTINGS)
    expect(parseSettings('nonsense')).toEqual(DEFAULT_SETTINGS)
  })

  it('keeps valid values and drops out-of-range ones', () => {
    const settings = parseSettings({
      font: 'lexend',
      lineSpacing: 2,
      letterSpacing: 5,
      theme: 'neon',
      plainBackground: true,
    })
    expect(settings).toMatchObject({
      font: 'lexend',
      lineSpacing: 2,
      letterSpacing: DEFAULT_SETTINGS.letterSpacing,
      theme: DEFAULT_SETTINGS.theme,
      plainBackground: true,
    })
  })
})
