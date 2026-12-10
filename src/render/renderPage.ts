import {
  boxHeight,
  boxWidth,
  paragraphText,
  textBoxOf,
  type OcrParagraph,
  type PageLayout,
} from '@/ocr/layout'
import {
  dilate,
  fillMasked,
  inkColor,
  inkMask,
  isBlank,
  medianColor,
  percentile,
  type Rgb,
} from './pixels'
import { FONT_FAMILIES, type ReadingSettings } from './settings'
import { fitParagraph } from './textFit'

/** Paragraphs recognised with less confidence than this are left as they are. */
const MIN_CONFIDENCE = 45

export interface RenderedPage {
  image: Blob
  /** Paragraphs that could not fit in their space even at the smallest size. */
  overflowing: number
}

function paragraphConfidence(paragraph: OcrParagraph): number {
  const lines = paragraph.lines
  return lines.reduce((total, line) => total + line.confidence, 0) / Math.max(1, lines.length)
}

function medianLineHeight(paragraphs: readonly OcrParagraph[]): number {
  return percentile(
    paragraphs.flatMap((paragraph) => paragraph.lines.map((line) => line.lineHeight)),
    0.5,
  )
}

function regionIsBlank(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
): boolean {
  if (width < 1 || height < 1) return true
  const data = context.getImageData(
    Math.round(x),
    Math.round(y),
    Math.round(width),
    Math.round(height),
  )
  return isBlank({ data: data.data, width: data.width, height: data.height })
}

/**
 * Free height below a paragraph: up to the next paragraph or the page margin,
 * at most the paragraph's own height, and only over plain paper.
 */
function spaceBelow(
  paragraph: OcrParagraph,
  layout: PageLayout,
  context: CanvasRenderingContext2D,
): number {
  const { box } = paragraph
  const gap = boxHeight(box) * 0.1
  let limit = layout.height - gap
  for (const other of layout.paragraphs) {
    if (other === paragraph) continue
    const overlaps = other.box.x0 < box.x1 && other.box.x1 > box.x0
    if (overlaps && other.box.y0 >= box.y1 - 1) limit = Math.min(limit, other.box.y0 - gap)
  }
  const space = Math.max(0, Math.min(limit - box.y1, boxHeight(box)))
  return regionIsBlank(context, box.x0, box.y1 + 1, boxWidth(box), space) ? space : 0
}

/**
 * Free width to the right of a paragraph: up to the next paragraph on the same
 * rows or the page's right margin (mirroring the left one), over plain paper.
 */
function spaceRight(
  paragraph: OcrParagraph,
  layout: PageLayout,
  context: CanvasRenderingContext2D,
): number {
  const { box } = paragraph
  const leftMargin = Math.min(...layout.paragraphs.map((other) => other.box.x0))
  let limit = layout.width - leftMargin
  for (const other of layout.paragraphs) {
    if (other === paragraph) continue
    const sameRows = other.box.y0 < box.y1 && other.box.y1 > box.y0
    if (sameRows && other.box.x0 >= box.x1 - 1)
      limit = Math.min(limit, other.box.x0 - leftMargin / 2)
  }
  const space = Math.max(0, limit - box.x1)
  return regionIsBlank(context, box.x1 + 1, box.y0, space, boxHeight(box)) ? space : 0
}

const rgb = ([r, g, b]: Rgb): string =>
  `rgb(${String(Math.round(r))}, ${String(Math.round(g))}, ${String(Math.round(b))})`

async function loadFont(family: string): Promise<void> {
  if (!('fonts' in document)) return
  await Promise.all([
    document.fonts.load(`400 32px ${family}`),
    document.fonts.load(`700 32px ${family}`),
  ])
}

/** JPEG is used for PDF export, which can embed it as is. */
export type RenderFormat = 'image/webp' | 'image/jpeg'

function canvasToBlob(canvas: HTMLCanvasElement, type: RenderFormat): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob)
        else reject(new Error('Could not encode the page'))
      },
      type,
      0.9,
    )
  })
}

/**
 * Redraws the page: the text of every paragraph is erased from the original
 * image (its background reconstructed from the surrounding paper) and written
 * again at the same place in the reading font.
 */
export async function renderPage(
  image: Blob,
  layout: PageLayout,
  settings: ReadingSettings,
  format: RenderFormat = 'image/webp',
): Promise<RenderedPage> {
  const family = FONT_FAMILIES[settings.font]
  await loadFont(family)
  const bitmap = await createImageBitmap(image)
  const canvas = document.createElement('canvas')
  canvas.width = layout.width
  canvas.height = layout.height
  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context) throw new Error('Canvas 2D is not available')
  context.drawImage(bitmap, 0, 0, layout.width, layout.height)
  bitmap.close()

  const bodySize = medianLineHeight(layout.paragraphs)
  let overflowing = 0

  for (const paragraph of layout.paragraphs) {
    const text = paragraphText(paragraph).trim()
    if (
      !text ||
      paragraph.ignored === true ||
      (paragraph.correctedText === undefined &&
        paragraph.textBox === undefined &&
        paragraphConfidence(paragraph) < MIN_CONFIDENCE)
    ) {
      continue
    }
    const lineSize = percentile(
      paragraph.lines.map((line) => line.lineHeight),
      0.5,
    )
    const pad = Math.max(2, Math.round(lineSize * 0.25))
    const x = Math.max(0, Math.floor(paragraph.box.x0 - pad))
    const y = Math.max(0, Math.floor(paragraph.box.y0 - pad))
    const width = Math.min(layout.width, Math.ceil(paragraph.box.x1 + pad)) - x
    const height = Math.min(layout.height, Math.ceil(paragraph.box.y1 + pad)) - y
    if (width <= 0 || height <= 0) continue

    // Measure the free space around the paragraph on the original image, before erasing.
    // Only single lines (titles, labels) may grow sideways; body text keeps its column.
    // A text area placed by the reader is used exactly as it is.
    const placed = paragraph.textBox !== undefined
    const target = textBoxOf(paragraph)
    const extraWidth =
      !placed && paragraph.lines.length === 1 ? spaceRight(paragraph, layout, context) : 0
    const extraHeight = placed ? 0 : spaceBelow(paragraph, layout, context)

    // 1. Erase the original text.
    const region = context.getImageData(x, y, width, height)
    const pixels = { data: region.data, width, height }
    const rects = paragraph.lines.map((line) => ({
      x: line.box.x0 - x - 2,
      y: line.box.y0 - y - 2,
      width: boxWidth(line.box) + 4,
      height: boxHeight(line.box) + 4,
    }))
    const ink = inkMask(pixels, rects)
    const erase = dilate(ink, width, height, Math.max(2, Math.round(lineSize * 0.12)))
    const paper = medianColor(pixels, erase, false) ?? [255, 255, 255]
    const textColor = inkColor(pixels, ink, paper) ?? [17, 17, 17]
    if (settings.plainBackground) {
      context.fillStyle = rgb(paper)
      context.fillRect(x, y, width, height)
      if (placed) context.fillRect(target.x0, target.y0, boxWidth(target), boxHeight(target))
    } else {
      fillMasked(pixels, erase)
      context.putImageData(region, x, y)
    }

    // 2. Write it again in the reading font.
    const weight = bodySize > 0 && lineSize > bodySize * 1.3 ? 700 : 400
    const font = (size: number) => `${String(weight)} ${String(size)}px ${family}`
    const spacing = (size: number) => {
      context.letterSpacing = `${String(settings.letterSpacing * size)}px`
      context.wordSpacing = `${String(settings.wordSpacing * size)}px`
    }
    const fit = fitParagraph({
      text,
      width: boxWidth(target) + extraWidth,
      height: boxHeight(target),
      extraHeight,
      fontSize: lineSize,
      minFontSize: Math.max(8, lineSize * 0.55),
      lineSpacing: settings.lineSpacing,
      measure: (value, size) => {
        context.font = font(size)
        spacing(size)
        return context.measureText(value).width
      },
    })
    if (!fit.fits) overflowing++

    context.font = font(fit.fontSize)
    spacing(fit.fontSize)
    context.fillStyle = rgb(textColor)
    context.textBaseline = 'alphabetic'
    fit.lines.forEach((line, index) => {
      context.fillText(line, target.x0, target.y0 + fit.fontSize * 0.9 + index * fit.lineHeight)
    })
  }

  return { image: await canvasToBlob(canvas, format), overflowing }
}
