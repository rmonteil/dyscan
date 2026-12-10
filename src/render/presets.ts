import { parseSettings, type ReadingSettings } from './settings'

/** The part of the settings a preset sets. Whether the page may grow stays the reader's choice. */
export type PresetSettings = Omit<ReadingSettings, 'keepTextSize'>

export const BUILT_IN_PRESET_IDS = ['comfort', 'spaced', 'classic', 'softDark'] as const
export type BuiltInPresetId = (typeof BUILT_IN_PRESET_IDS)[number]

/**
 * Presets that ship with Dyscan, based on published guidance:
 * - comfort: WCAG 2.2 SC 1.4.12 Text Spacing (0.12em letters, 0.16em words, 1.5 lines) and
 *   the British Dyslexia Association style guide (1.5 line spacing, cream background,
 *   dark grey rather than black text).
 * - spaced: Zorzi et al. 2012 (PNAS), extra letter spacing helps dyslexic children read faster
 *   with fewer errors; Rello et al. 2013, 18pt text; Rello & Bigham 2017, warm backgrounds.
 * - classic: Rello & Baeza-Yates 2013, plain sans-serif fonts did as well as OpenDyslexic;
 *   the BDA recommends sans-serif fonts.
 * - softDark: a comfort preference (no dyslexia study), avoiding pure white on black (BDA).
 */
export const BUILT_IN_PRESETS: Record<BuiltInPresetId, PresetSettings> = {
  comfort: {
    font: 'opendyslexic',
    letterSpacing: 0.12,
    wordSpacing: 0.16,
    lineSpacing: 1.5,
    readingSize: 1.25,
    plainBackground: false,
    textColor: 'original',
    paperColor: 'original',
    lineStripes: false,
    pageTint: 'none',
    brightness: 0,
    contrast: 0,
    darkPage: false,
    grayscale: false,
    cleanPaper: false,
    textColoring: 'none',
    speechRate: 0.9,
    theme: 'cream',
  },
  spaced: {
    font: 'atkinson',
    letterSpacing: 0.2,
    wordSpacing: 0.35,
    lineSpacing: 1.8,
    readingSize: 1.5,
    plainBackground: true,
    textColor: 'darkGrey',
    paperColor: 'peach',
    lineStripes: false,
    pageTint: 'none',
    brightness: 0,
    contrast: 0,
    darkPage: false,
    grayscale: false,
    cleanPaper: false,
    textColoring: 'none',
    speechRate: 0.9,
    theme: 'peach',
  },
  classic: {
    font: 'system',
    letterSpacing: 0.05,
    wordSpacing: 0.1,
    lineSpacing: 1.5,
    readingSize: 1.25,
    plainBackground: false,
    textColor: 'original',
    paperColor: 'original',
    lineStripes: false,
    pageTint: 'none',
    brightness: 0,
    contrast: 0,
    darkPage: false,
    grayscale: false,
    cleanPaper: false,
    textColoring: 'none',
    speechRate: 0.9,
    theme: 'white',
  },
  softDark: {
    font: 'lexend',
    letterSpacing: 0.12,
    wordSpacing: 0.16,
    lineSpacing: 1.6,
    readingSize: 1.25,
    plainBackground: true,
    textColor: 'original',
    paperColor: 'original',
    lineStripes: false,
    pageTint: 'none',
    brightness: 0,
    contrast: 0,
    darkPage: true,
    grayscale: false,
    cleanPaper: false,
    textColoring: 'none',
    speechRate: 0.9,
    theme: 'dark',
  },
}

/** Settings saved by the reader under a name. */
export interface PersonalPreset {
  id: string
  name: string
  settings: PresetSettings
}

export function presetOf(settings: ReadingSettings): PresetSettings {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { keepTextSize, ...preset } = settings
  return preset
}

/** Whether the settings are those of a preset. */
export function matchesPreset(settings: ReadingSettings, preset: PresetSettings): boolean {
  const current = presetOf(settings)
  return (Object.keys(preset) as (keyof PresetSettings)[]).every((key) =>
    typeof preset[key] === 'number'
      ? Math.abs((current[key] as number) - preset[key]) < 1e-6
      : current[key] === preset[key],
  )
}

/** Reads personal presets saved by an older or newer version, dropping invalid entries. */
export function parsePresets(raw: unknown): PersonalPreset[] {
  if (!Array.isArray(raw)) return []
  return raw.flatMap((entry: unknown) => {
    if (typeof entry !== 'object' || entry === null) return []
    const { id, name, settings } = entry as Record<string, unknown>
    if (typeof id !== 'string' || typeof name !== 'string' || !name.trim()) return []
    return [{ id, name: name.trim(), settings: presetOf(parseSettings(settings)) }]
  })
}
