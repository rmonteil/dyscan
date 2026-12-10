/**
 * Colouring that helps decoding, as in tools used at school (LireCouleur, Coloriƨ):
 * - words: every other word in a second colour, to see where words start and end;
 * - letters: b, d, p and q, often mixed up, each in its own colour;
 * - syllables: every other written syllable in a second colour.
 */
export const TEXT_COLORINGS = ['none', 'words', 'letters', 'syllables'] as const
export type TextColoring = (typeof TEXT_COLORINGS)[number]

/** A piece of text and its colour: an index in the palette, or null for the normal colour. */
export interface Segment {
  text: string
  tone: number | null
}

/** Palettes for light and dark backgrounds: 0 and 1 alternate; 0 to 3 are b, d, p, q. */
export const TONES_ON_LIGHT = ['#c2410c', '#1d4ed8', '#15803d', '#9333ea'] as const
export const TONES_ON_DARK = ['#fdba74', '#93c5fd', '#86efac', '#d8b4fe'] as const

const LETTER_TONES: Readonly<Record<string, number>> = { b: 0, d: 1, p: 2, q: 3 }

const VOWELS = new Set('aeiouyàâäéèêëîïôöùûüÿœæ')
/** Pairs of consonants that start a syllable together (bl, tr, ch…). */
const ONSETS = new Set([
  'bl',
  'br',
  'cl',
  'cr',
  'dr',
  'fl',
  'fr',
  'gl',
  'gr',
  'pl',
  'pr',
  'tr',
  'vr',
  'ch',
  'ph',
  'th',
  'gn',
  'qu',
  'gu',
])

const isLetter = (character: string) => /\p{L}/u.test(character)

/** Whether a letter of a word is a vowel; the u of "qu" and "gu" before a vowel is not. */
function vowelAt(word: string, index: number): boolean {
  const character = word[index]?.toLowerCase() ?? ''
  if (!VOWELS.has(character)) return false
  if (character === 'u' && index > 0) {
    const before = word[index - 1]?.toLowerCase()
    if (before === 'q' || (before === 'g' && VOWELS.has(word[index + 1]?.toLowerCase() ?? ''))) {
      return false
    }
  }
  return true
}

/**
 * Splits a word into written syllables with the school rules: one consonant between vowels
 * starts the next syllable (ca-ba-ne); two are split (par-tir) unless they belong together
 * (ta-ble, a-che-ter); a group of vowels stays together. An approximation, for colouring.
 */
export function syllables(word: string): string[] {
  const nuclei: { start: number; end: number }[] = []
  for (let index = 0; index < word.length; index++) {
    if (!vowelAt(word, index)) continue
    const last = nuclei.at(-1)
    if (last && last.end === index) last.end = index + 1
    else nuclei.push({ start: index, end: index + 1 })
  }
  if (nuclei.length <= 1) return [word]
  const cuts: number[] = []
  for (let index = 1; index < nuclei.length; index++) {
    const previous = nuclei[index - 1]
    const next = nuclei[index]
    if (!previous || !next) continue
    const consonants = word.slice(previous.end, next.start).toLowerCase()
    let cut: number
    if (consonants.length <= 1) cut = previous.end
    else if (ONSETS.has(consonants.slice(-2))) cut = next.start - 2
    else cut = next.start - 1
    // "qu" and "gu" count as one consonant: keep them together.
    if (consonants.length === 2 && ONSETS.has(consonants) && cut > previous.end) cut = previous.end
    cuts.push(cut)
  }
  // A word-final consonant group stays with the last syllable (already the case), and the
  // first syllable takes the consonants before the first vowel.
  const parts: string[] = []
  let from = 0
  for (const cut of cuts) {
    if (cut > from) {
      parts.push(word.slice(from, cut))
      from = cut
    }
  }
  parts.push(word.slice(from))
  return parts
}

/** Splits a line of text into coloured pieces. Spaces and punctuation keep the normal colour. */
export function colorSegments(text: string, coloring: TextColoring): Segment[] {
  if (coloring === 'none' || !text) return [{ text, tone: null }]
  const segments: Segment[] = []
  const push = (piece: string, tone: number | null) => {
    if (!piece) return
    const last = segments.at(-1)
    if (last && last.tone === tone) last.text += piece
    else segments.push({ text: piece, tone })
  }
  if (coloring === 'letters') {
    for (const character of text) push(character, LETTER_TONES[character.toLowerCase()] ?? null)
    return segments
  }
  let alternate = 0
  for (const token of text.match(/[\p{L}\p{M}]+|[^\p{L}\p{M}]+/gu) ?? []) {
    if (!isLetter(token[0] ?? '')) {
      push(token, null)
      continue
    }
    const pieces = coloring === 'words' ? [token] : syllables(token)
    for (const piece of pieces) {
      push(piece, alternate)
      alternate = 1 - alternate
    }
  }
  return segments
}
