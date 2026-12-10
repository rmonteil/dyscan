export const READING_FONTS = ['opendyslexic', 'lexend', 'atkinson', 'system'] as const
export type ReadingFont = (typeof READING_FONTS)[number]

export const READING_THEMES = ['cream', 'white', 'dark'] as const
export type ReadingTheme = (typeof READING_THEMES)[number]

export interface ReadingSettings {
  font: ReadingFont
  /** Extra space between letters, in em. */
  letterSpacing: number
  /** Extra space between words, in em. */
  wordSpacing: number
  /** Distance between lines, as a multiple of the font size. */
  lineSpacing: number
  /** Replace the background of rewritten text with a plain colour instead of reconstructing it. */
  plainBackground: boolean
  /** Text size in the reading view, in rem. */
  readingSize: number
  theme: ReadingTheme
}

export const DEFAULT_SETTINGS: ReadingSettings = {
  font: 'opendyslexic',
  letterSpacing: 0,
  wordSpacing: 0.08,
  lineSpacing: 1.5,
  plainBackground: false,
  readingSize: 1.25,
  theme: 'cream',
}

/** CSS font-family for each font choice. */
export const FONT_FAMILIES: Record<ReadingFont, string> = {
  opendyslexic: "'OpenDyslexic', sans-serif",
  lexend: "'Lexend', sans-serif",
  atkinson: "'Atkinson Hyperlegible Next', sans-serif",
  system: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
}

export const FONT_LABELS: Record<ReadingFont, string> = {
  opendyslexic: 'OpenDyslexic',
  lexend: 'Lexend',
  atkinson: 'Atkinson Hyperlegible',
  system: 'System',
}

function isOneOf<T extends string>(values: readonly T[], value: unknown): value is T {
  return typeof value === 'string' && (values as readonly string[]).includes(value)
}

function numberIn(value: unknown, min: number, max: number, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max
    ? value
    : fallback
}

/** Reads settings saved by an older or newer version, keeping only valid values. */
export function parseSettings(raw: unknown): ReadingSettings {
  const value = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {}
  const d = DEFAULT_SETTINGS
  return {
    font: isOneOf(READING_FONTS, value.font) ? value.font : d.font,
    letterSpacing: numberIn(value.letterSpacing, 0, 0.3, d.letterSpacing),
    wordSpacing: numberIn(value.wordSpacing, 0, 1, d.wordSpacing),
    lineSpacing: numberIn(value.lineSpacing, 1, 2.5, d.lineSpacing),
    plainBackground:
      typeof value.plainBackground === 'boolean' ? value.plainBackground : d.plainBackground,
    readingSize: numberIn(value.readingSize, 0.875, 2.5, d.readingSize),
    theme: isOneOf(READING_THEMES, value.theme) ? value.theme : d.theme,
  }
}
