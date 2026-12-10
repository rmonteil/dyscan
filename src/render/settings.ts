export const READING_FONTS = ['opendyslexic', 'lexend', 'atkinson', 'system'] as const
export type ReadingFont = (typeof READING_FONTS)[number]

export const READING_THEMES = ['cream', 'peach', 'white', 'dark'] as const
export type ReadingTheme = (typeof READING_THEMES)[number]

/** Colours the rewritten text can be drawn in; `original` keeps the colour of the page's ink. */
export const TEXT_COLORS = ['original', 'darkGrey', 'black', 'navy', 'brown'] as const
export type TextColor = (typeof TEXT_COLORS)[number]

/**
 * Colours of the plain background behind rewritten text; `original` uses the page's paper.
 * Pastels rather than pure white (BDA style guide); warm tints first (Rello & Bigham 2017).
 */
export const PAPER_COLORS = ['original', 'cream', 'peach', 'lemon', 'mint', 'sky', 'white'] as const
export type PaperColor = (typeof PAPER_COLORS)[number]

export const TEXT_COLOR_VALUES: Record<Exclude<TextColor, 'original'>, string> = {
  darkGrey: '#2b2b2b',
  black: '#111111',
  navy: '#1e2a5a',
  brown: '#4a3426',
}

export const PAPER_COLOR_VALUES: Record<Exclude<PaperColor, 'original'>, string> = {
  cream: '#fdf6e3',
  peach: '#edd1b0',
  lemon: '#fbf5c4',
  mint: '#dff3e4',
  sky: '#dcebf7',
  white: '#fffdf7',
}

/** Coloured overlays for the whole page, like coloured reading sheets. */
export const PAGE_TINTS = ['none', 'yellow', 'peach', 'rose', 'blue', 'green', 'lilac'] as const
export type PageTint = (typeof PAGE_TINTS)[number]

export const PAGE_TINT_VALUES: Record<Exclude<PageTint, 'none'>, [number, number, number]> = {
  yellow: [255, 236, 140],
  peach: [255, 204, 160],
  rose: [255, 190, 205],
  blue: [170, 210, 255],
  green: [190, 240, 190],
  lilac: [215, 195, 255],
}

export { TEXT_COLORINGS, type TextColoring } from './coloring'
import { TEXT_COLORINGS, type TextColoring } from './coloring'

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
  /** Colour of the rewritten text on the page. */
  textColor: TextColor
  /** Colour of the plain background behind rewritten text (used with `plainBackground`). */
  paperColor: PaperColor
  /** Tint every other line in two colours, so the eye does not skip or repeat a line. */
  lineStripes: boolean
  /** Whole-page overlay colour. */
  pageTint: PageTint
  /** Whole-page brightness, from -0.5 to 0.5. */
  brightness: number
  /** Whole-page contrast, from -0.5 to 0.5. */
  contrast: number
  /** Show the whole page dark, with light text. */
  darkPage: boolean
  /** Show the whole page in grey levels. */
  grayscale: boolean
  /** Remove shadows and yellowed paper from photos ("scan" look). */
  cleanPaper: boolean
  /** Colouring of words, confusable letters or syllables, to help decoding. */
  textColoring: TextColoring
  /** Speed of reading aloud, 1 being the voice's normal speed. */
  speechRate: number
  /** Keep the text at its original size, making the page taller where it no longer fits. */
  keepTextSize: boolean
  /** Text size in the reading view, in rem. */
  readingSize: number
  theme: ReadingTheme
}

/** The "Comfort" preset: the text spacing of WCAG 2.2 (SC 1.4.12) and the BDA style guide. */
export const DEFAULT_SETTINGS: ReadingSettings = {
  font: 'opendyslexic',
  letterSpacing: 0.12,
  wordSpacing: 0.16,
  lineSpacing: 1.5,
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
  keepTextSize: true,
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
    textColor: isOneOf(TEXT_COLORS, value.textColor) ? value.textColor : d.textColor,
    paperColor: isOneOf(PAPER_COLORS, value.paperColor) ? value.paperColor : d.paperColor,
    lineStripes: typeof value.lineStripes === 'boolean' ? value.lineStripes : d.lineStripes,
    pageTint: isOneOf(PAGE_TINTS, value.pageTint) ? value.pageTint : d.pageTint,
    brightness: numberIn(value.brightness, -0.5, 0.5, d.brightness),
    contrast: numberIn(value.contrast, -0.5, 0.5, d.contrast),
    darkPage: typeof value.darkPage === 'boolean' ? value.darkPage : d.darkPage,
    grayscale: typeof value.grayscale === 'boolean' ? value.grayscale : d.grayscale,
    cleanPaper: typeof value.cleanPaper === 'boolean' ? value.cleanPaper : d.cleanPaper,
    textColoring: isOneOf(TEXT_COLORINGS, value.textColoring) ? value.textColoring : d.textColoring,
    speechRate: numberIn(value.speechRate, 0.5, 1.5, d.speechRate),
    keepTextSize: typeof value.keepTextSize === 'boolean' ? value.keepTextSize : d.keepTextSize,
    readingSize: numberIn(value.readingSize, 0.875, 2.5, d.readingSize),
    theme: isOneOf(READING_THEMES, value.theme) ? value.theme : d.theme,
  }
}

/** Tints of the line stripes, alternating line by line: a soft yellow and a soft blue. */
export const STRIPE_COLORS = ['rgb(255 200 60 / 30%)', 'rgb(90 160 255 / 22%)'] as const
