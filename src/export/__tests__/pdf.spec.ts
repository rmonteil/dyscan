// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs'
import { buildImagePdf, fileNameFor, PAGE_WIDTH, pdfString } from '../pdf'

const fakeJpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xd9])

describe('buildImagePdf', () => {
  const bytes = buildImagePdf(
    [
      {
        jpeg: fakeJpeg,
        width: 1000,
        height: 1414,
        lines: [
          { text: 'Le cycle de l’eau', box: { x0: 100, y0: 100, x1: 600, y1: 160 } },
          { text: 'Œuvre (brouillon) à 50 €', box: { x0: 100, y0: 200, x1: 900, y1: 240 } },
        ],
      },
      { jpeg: fakeJpeg, width: 2000, height: 1000 },
    ],
    'Le cycle de l’eau',
  )
  const text = new TextDecoder('latin1').decode(bytes)

  it('points every cross-reference entry at its object', () => {
    const entries = [...text.matchAll(/^(\d{10}) 00000 n $/gm)].map((match) => Number(match[1]))
    expect(entries).toHaveLength(10)
    entries.forEach((offset, index) => {
      expect(text.slice(offset).startsWith(`${String(index + 1)} 0 obj`)).toBe(true)
    })
    const startxref = Number(/startxref\n(\d+)/.exec(text)?.[1])
    expect(text.slice(startxref).startsWith('xref')).toBe(true)
  })

  it('is read by pdf.js with one page per image, sized to the image', async () => {
    const task = getDocument({ data: bytes.slice() })
    const pdf = await task.promise
    expect(pdf.numPages).toBe(2)
    const first = await pdf.getPage(1)
    expect(first.view[2]).toBeCloseTo(PAGE_WIDTH)
    expect(first.view[3]).toBeCloseTo(PAGE_WIDTH * 1.414)
    const second = await pdf.getPage(2)
    expect(second.view[3]).toBeCloseTo(PAGE_WIDTH / 2)
    const { info } = (await pdf.getMetadata()) as { info: { Title?: string } }
    expect(info.Title).toBe('Le cycle de l’eau')
    const content = await first.getTextContent()
    const items = content.items.filter((item) => 'str' in item && item.str.trim() !== '')
    expect(items.map((item) => ('str' in item ? item.str : ''))).toEqual([
      'Le cycle de l’eau',
      'Œuvre (brouillon) à 50 €',
    ])
    // The first line starts where its box starts on the image.
    const [firstItem] = items
    const x = firstItem && 'transform' in firstItem ? (firstItem.transform as number[])[4] : 0
    expect(x).toBeCloseTo(100 * (PAGE_WIDTH / 1000))
    await task.destroy()
  })
})

describe('pdfString', () => {
  it('encodes text as UTF-16BE', () => {
    expect(pdfString('é')).toBe('<FEFF00E9>')
  })
})

describe('fileNameFor', () => {
  it('removes characters that file systems reject', () => {
    expect(fileNameFor('Maths: ch. 3/4 ', 'pdf')).toBe('Maths ch. 3 4.pdf')
    expect(fileNameFor('  ', 'pdf')).toBe('Dyscan.pdf')
  })
})
