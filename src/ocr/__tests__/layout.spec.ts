import { describe, expect, it } from 'vitest'
import {
  estimateLineHeight,
  isRewritten,
  joinLineFragments,
  splitLine,
  groupLinesIntoParagraphs,
  layoutText,
  unionBox,
  type OcrLine,
} from '@/ocr/layout'

function line(text: string, y0: number, height: number, x0 = 50, x1 = 500): OcrLine {
  return {
    text,
    box: { x0, x1, y0, y1: y0 + height },
    lineHeight: height,
    confidence: 95,
    words: [],
  }
}

describe('unionBox', () => {
  it('covers every box', () => {
    expect(
      unionBox([
        { x0: 10, y0: 20, x1: 30, y1: 40 },
        { x0: 5, y0: 25, x1: 50, y1: 35 },
      ]),
    ).toEqual({ x0: 5, y0: 20, x1: 50, y1: 40 })
  })
})

describe('groupLinesIntoParagraphs', () => {
  it('keeps evenly spaced lines of the same size together', () => {
    const paragraphs = groupLinesIntoParagraphs([line('a', 100, 20), line('b', 126, 20)])
    expect(paragraphs).toHaveLength(1)
    expect(paragraphs[0]?.box).toEqual({ x0: 50, x1: 500, y0: 100, y1: 146 })
  })

  it('separates a heading from body text', () => {
    const paragraphs = groupLinesIntoParagraphs([line('Title', 50, 40), line('body', 100, 20)])
    expect(paragraphs.map((p) => p.lines.map((l) => l.text))).toEqual([['Title'], ['body']])
  })

  it('splits on a large vertical gap', () => {
    const paragraphs = groupLinesIntoParagraphs([line('a', 100, 20), line('b', 200, 20)])
    expect(paragraphs).toHaveLength(2)
  })

  it('keeps interleaved columns apart', () => {
    const paragraphs = groupLinesIntoParagraphs([
      line('left 1', 100, 20, 50, 300),
      line('right 1', 100, 20, 350, 600),
      line('left 2', 126, 20, 50, 300),
      line('right 2', 126, 20, 350, 600),
    ])
    expect(paragraphs.map((p) => p.lines.map((l) => l.text))).toEqual([
      ['left 1', 'left 2'],
      ['right 1', 'right 2'],
    ])
  })
})

describe('layoutText', () => {
  it('joins lines with spaces and paragraphs with blank lines', () => {
    const paragraphs = groupLinesIntoParagraphs([
      line('Title', 50, 40),
      line('first', 100, 20),
      line('second', 126, 20),
    ])
    expect(layoutText({ source: 'tesseract', width: 600, height: 800, paragraphs })).toBe(
      'Title\n\nfirst second',
    )
  })
})

describe('estimateLineHeight', () => {
  it('follows the x-height of the shortest word', () => {
    // Body text at about 19px: short words are 9px tall, others 13 to 17px.
    const body = [16, 11, 13, 13, 11, 13, 9, 9, 13, 13, 11, 9, 13, 17]
    expect(estimateLineHeight(body, 17)).toBeCloseTo(19, 0)
    // A 30px title without descenders.
    expect(estimateLineHeight([20, 21, 14, 14], 21)).toBeCloseTo(29, 0)
    // The same body size on a line with a single short word.
    expect(estimateLineHeight([13, 17, 16, 13, 13, 9, 13], 17)).toBeCloseTo(19, 0)
  })

  it('ignores punctuation and falls back to the box height for short lines', () => {
    expect(estimateLineHeight([3, 13, 13], 17)).toBe(17)
    expect(estimateLineHeight([13], 17)).toBe(17)
  })
})

describe('splitLine', () => {
  const word = (text: string, x0: number, x1: number, confidence = 90) => ({
    text,
    box: { x0, y0: 100, x1, y1: 117 },
    confidence,
  })
  const ocrLine = (words: ReturnType<typeof word>[]): OcrLine => ({
    text: words.map((item) => item.text).join(' '),
    box: unionBox(words.map((item) => item.box)),
    lineHeight: 19,
    confidence: 80,
    words,
  })

  it('splits table cells and columns at wide gaps', () => {
    const parts = splitLine(
      ocrLine([word('janvier', 50, 120), word('pouvoir', 300, 370), word('propre', 550, 610)]),
    )
    expect(parts.map((part) => [part.text, part.box.x0, part.box.x1])).toEqual([
      ['janvier', 50, 120],
      ['pouvoir', 300, 370],
      ['propre', 550, 610],
    ])
  })

  it('keeps ordinary word spacing together', () => {
    const parts = splitLine(ocrLine([word('Les', 50, 80), word('enfants', 88, 160)]))
    expect(parts.map((part) => part.text)).toEqual(['Les enfants'])
  })

  it('leaves dotted lines and unsure noise on the page', () => {
    const parts = splitLine(
      ocrLine([
        word('Prénom', 50, 120),
        word('……………', 125, 300),
        word('EERE', 305, 350, 12),
        word('Date', 360, 400),
      ]),
    )
    expect(parts.map((part) => part.text)).toEqual(['Prénom', 'Date'])
    expect(parts[0]?.confidence).toBe(90)
  })
})

describe('isRewritten', () => {
  const paragraph = (text: string, confidence = 90) => ({
    box: { x0: 0, y0: 0, x1: 10, y1: 10 },
    lines: [{ ...line(text, 0, 10), confidence }],
  })

  it('rewrites confident text', () => {
    expect(isRewritten(paragraph('Le chat dort'))).toBe(true)
    expect(isRewritten(paragraph('3'))).toBe(true)
  })

  it('leaves unsure text, stray marks and ignored paragraphs alone', () => {
    expect(isRewritten(paragraph('Le chat dort', 30))).toBe(false)
    expect(isRewritten(paragraph('| / ©'))).toBe(false)
    expect(isRewritten({ ...paragraph('Le chat dort'), ignored: true })).toBe(false)
  })

  it('always rewrites what the reader corrected', () => {
    expect(isRewritten({ ...paragraph('| /', 10), correctedText: 'Le chat' })).toBe(true)
  })
})

describe('worksheet layouts', () => {
  const word = (text: string, x0: number, x1: number, y0 = 100, y1 = 117, confidence = 90) => ({
    text,
    box: { x0, y0, x1, y1 },
    confidence,
  })

  it('leaves table borders read as letters out, and splits the cells', () => {
    // A table row read through a crooked border: the line box is twice as tall as the words.
    const words = [
      word('|', 40, 44, 80, 130),
      word('mange', 60, 140),
      word('|', 300, 304, 80, 130),
      word('court|', 330, 400),
      word('regarde', 600, 700),
    ]
    const parts = splitLine({
      text: words.map((item) => item.text).join(' '),
      box: unionBox(words.map((item) => item.box)),
      lineHeight: 50,
      confidence: 90,
      words,
    })
    expect(parts.map((part) => part.text)).toEqual(['mange', 'court', 'regarde'])
  })

  it('sizes a lone word from its letters', () => {
    // At a 50px font: "nage" spans x-height and descender, "écrit" accent to baseline.
    expect(estimateLineHeight([35], 35, ['nage'])).toBeCloseTo(50, 0)
    expect(estimateLineHeight([36], 36, ['écrit'])).toBeCloseTo(50, 0)
    expect(estimateLineHeight([24], 24, ['une'])).toBeCloseTo(50, 0)
  })

  it('sizes a line without short words from its letters', () => {
    const texts = ['Le', 'vieux', 'de', 'jardinier', 'cueille', 'les', 'cerises']
    const heights = [36, 36, 36, 47, 36, 36, 36]
    expect(estimateLineHeight(heights, 47, texts)).toBeCloseTo(50, 0)
  })

  it('keeps centred sentences apart, one per line', () => {
    const sentence = (text: string, y0: number, x0: number, x1: number): OcrLine => ({
      ...line(text, y0, 40, x0, x1),
      lineHeight: 50,
      words: [word(text.split(' ')[0] ?? '', x0, x0 + 120, y0, y0 + 40)],
    })
    const paragraphs = groupLinesIntoParagraphs([
      sentence('Le vieux de jardinier cueille les cerises mûres.', 100, 440, 1520),
      sentence('Nathan joue aux billes avec ses comme camarades.', 150, 340, 1620),
      sentence('Valérie puis donne de l’herbe fraîche à ses lapins.', 200, 300, 1650),
      sentence('Au printemps, les abeilles volent sur de fleurs.', 250, 310, 1630),
      sentence('Le train pour Marseille partira à 8 heures du quai numéro 12.', 300, 150, 1800),
    ])
    expect(paragraphs).toHaveLength(5)
  })

  it('still joins the wrapped lines of a paragraph that end a sentence', () => {
    const paragraphs = groupLinesIntoParagraphs([
      line('Le soleil réchauffe la mer et la vapeur monte vers le ciel.', 100, 20, 50, 600),
      line('Elle forme les nuages, puis la pluie.', 126, 20, 50, 380),
    ])
    expect(paragraphs).toHaveLength(1)
  })

  it('separates a label from the table row just below it', () => {
    const paragraphs = groupLinesIntoParagraphs([
      { ...line('Le garagiste', 1500, 48, 510, 800), lineHeight: 50 },
      { ...line('répare', 1598, 48, 451, 607), lineHeight: 50 },
    ])
    expect(paragraphs).toHaveLength(2)
  })

  it('needs more confidence to rewrite a few letters', () => {
    const paragraph = (text: string, confidence: number) => ({
      box: { x0: 0, y0: 0, x1: 10, y1: 10 },
      lines: [{ ...line(text, 0, 10), confidence }],
    })
    expect(isRewritten(paragraph('ac', 49))).toBe(false)
    expect(isRewritten(paragraph('lave', 49))).toBe(true)
    expect(isRewritten(paragraph('Le', 90))).toBe(true)
  })
})

describe('dotted lines stuck to a word', () => {
  it('are left out of the word', () => {
    const words = [
      { text: 'Lechat.....', box: { x0: 10, y0: 0, x1: 200, y1: 20 }, confidence: 90 },
      { text: 'une', box: { x0: 210, y0: 0, x1: 250, y1: 20 }, confidence: 90 },
      { text: 'souris.', box: { x0: 260, y0: 0, x1: 330, y1: 20 }, confidence: 90 },
    ]
    const [part] = splitLine({
      text: '',
      box: unionBox(words.map((word) => word.box)),
      lineHeight: 26,
      confidence: 90,
      words,
    })
    expect(part?.text).toBe('Lechat une souris.')
  })
})

describe('joinLineFragments', () => {
  const word = (text: string, x0: number, x1: number, y0: number) => ({
    text,
    box: { x0, y0, x1, y1: y0 + 40 },
    confidence: 90,
  })
  const fromWords = (words: ReturnType<typeof word>[]): OcrLine => ({
    text: words.map((item) => item.text).join(' '),
    box: unionBox(words.map((item) => item.box)),
    lineHeight: 50,
    confidence: 90,
    words,
  })

  it('joins the end of a crooked line read as a block of its own, and a word cut in two', () => {
    const start = fromWords([word('Complète', 100, 300, 466), word('recopia', 900, 1035, 460)])
    const end = fromWords([word('nt', 1040, 1080, 450), word('le', 1100, 1140, 448)])
    const below = fromWords([word('Valérie', 500, 700, 560)])
    const joined = joinLineFragments([[start], [end, below]])
    expect(joined[0]?.map((line) => line.text)).toEqual(['Complète recopiant le'])
    expect(joined[1]?.map((line) => line.text)).toEqual(['Valérie'])
  })

  it('leaves columns apart', () => {
    const left = fromWords([word('gauche', 100, 300, 100)])
    const right = fromWords([word('droite', 500, 700, 100)])
    expect(joinLineFragments([[left], [right]]).map((lines) => lines.length)).toEqual([1, 1])
  })
})
