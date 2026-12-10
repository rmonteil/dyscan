import {
  boxHeight,
  boxWidth,
  isRewritten,
  paragraphText,
  textBoxOf,
  type Box,
  type OcrParagraph,
  type PageLayout,
} from '@/ocr/layout'
import {
  dilate,
  fillMasked,
  inkColor,
  inkMask,
  freeColumns,
  isBlank,
  medianColor,
  percentile,
  type Rgb,
} from './pixels'
import { colorSegments, TONES_ON_DARK, TONES_ON_LIGHT } from './coloring'
import { applyPageFilters, cleanPaper, hasFilters, type PageFilters } from './pageFilters'
import {
  FONT_FAMILIES,
  PAGE_TINT_VALUES,
  PAPER_COLOR_VALUES,
  STRIPE_COLORS,
  TEXT_COLOR_VALUES,
  type ReadingSettings,
} from './settings'
import {
  fitParagraph,
  bodySize as bodyTextSize,
  harmonizeSizes,
  snapToBody,
  spacingBase,
  type FitRequest,
  type FitResult,
} from './textFit'

export interface RenderedPage {
  image: Blob
  /** Paragraphs that could not fit in their space even at the smallest size. */
  overflowing: number
  /** Size of the rendered page, taller than the original when the page grew. */
  width: number
  height: number
  /** Space added to the page, in original image rows, to keep text at its size. */
  insertions: PageInsertion[]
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
 * Free width beside a single line, to the right or to the left: up to the first ink on the
 * line's rows (a table border, a dotted line, other text), the next paragraph on the same rows,
 * or the page's margin (mirroring the left one), less a small gap.
 */
function spaceBeside(
  paragraph: OcrParagraph,
  layout: PageLayout,
  context: CanvasRenderingContext2D,
  side: 'left' | 'right',
  lineSize: number,
): number {
  const { box } = paragraph
  const leftMargin = Math.min(...layout.paragraphs.map((other) => other.box.x0))
  let limit = side === 'right' ? layout.width - leftMargin : leftMargin
  for (const other of layout.paragraphs) {
    if (other === paragraph) continue
    if (other.box.y0 >= box.y1 || other.box.y1 <= box.y0) continue
    if (side === 'right' && other.box.x0 >= box.x1 - 1)
      limit = Math.min(limit, other.box.x0 - leftMargin / 2)
    if (side === 'left' && other.box.x1 <= box.x0 + 1)
      limit = Math.max(limit, other.box.x1 + leftMargin / 2)
  }
  const reach = Math.floor(side === 'right' ? limit - box.x1 : box.x0 - limit)
  if (reach < 2) return 0
  // The middle of the line's rows: clear of the borders above and below a table cell.
  const top = Math.round(box.y0 + boxHeight(box) * 0.2)
  const rows = Math.max(1, Math.round(boxHeight(box) * 0.6))
  const x = side === 'right' ? Math.ceil(box.x1) + 1 : Math.floor(box.x0) - reach
  const region = context.getImageData(x, top, reach, rows)
  const free = freeColumns(
    { data: region.data, width: region.width, height: region.height },
    side === 'left',
  )
  return Math.max(0, free - lineSize * 0.3)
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

export interface RenderOptions {
  /**
   * Width of the image made, in pixels, when the page is wider: enough for the screen,
   * and much quicker to encode than the full page.
   */
  maxWidth?: number
}

/** A copy of the canvas no wider than `maxWidth`, or the canvas itself when it fits. */
function scaledDown(canvas: HTMLCanvasElement, maxWidth = Infinity): HTMLCanvasElement {
  if (canvas.width <= maxWidth) return canvas
  const scaled = document.createElement('canvas')
  scaled.width = Math.round(maxWidth)
  scaled.height = Math.round((canvas.height * maxWidth) / canvas.width)
  const context = scaled.getContext('2d')
  if (!context) return canvas
  context.imageSmoothingQuality = 'high'
  context.drawImage(canvas, 0, 0, scaled.width, scaled.height)
  return scaled
}

/** JPEG: it encodes several times faster than WebP, and the PDF export embeds it as is. */
function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob)
        else reject(new Error('Could not encode the page'))
      },
      'image/jpeg',
      0.9,
    )
  })
}

/**
 * A single line (a label, a sentence of a worksheet) that fits nowhere at the smallest size:
 * wrapped, it would be written over the line below. It stays on one line, as large as the
 * width allows.
 */
function onOneLine(request: FitRequest, fallback: FitResult): FitResult {
  const width = request.measure(request.text, fallback.fontSize)
  if (width <= 0) return fallback
  const fontSize = Math.min(fallback.fontSize, (fallback.fontSize * request.width) / width)
  return {
    fontSize,
    lineHeight: fontSize * request.lineSpacing,
    lines: [request.text],
    height: fontSize * 1.2,
    fits: true,
  }
}

/** Height added to the page below a given row, to keep the text at its size. */
export interface PageInsertion {
  /** Row of the original image where the space is added. */
  y: number
  height: number
}

/** Where a row of the original image ends up once space has been added above it. */
export function shiftY(y: number, insertions: readonly PageInsertion[]): number {
  return insertions.reduce(
    (total, insertion) => (insertion.y <= y ? total + insertion.height : total),
    y,
  )
}

/** Share of the paragraphs of one size allowed to be written smaller than the others. */
const CRAMPED_SHARE = 0.1

interface Plan {
  paragraph: OcrParagraph
  text: string
  lineSize: number
  target: Box
  placed: boolean
  fit: FitResult
  /** Where the lines start: the paragraph's left edge, or further left for a single line
   * that grew to the left. */
  left: number
}

/**
 * Redraws the page: the text of every paragraph is erased from the original
 * image (its background reconstructed from the surrounding paper) and written
 * again at the same place in the reading font. With `keepTextSize`, text that no
 * longer fits keeps its size and the page grows below it instead.
 */
export async function renderPage(
  image: Blob,
  layout: PageLayout,
  settings: ReadingSettings,
  options: RenderOptions = {},
): Promise<RenderedPage> {
  const family = FONT_FAMILIES[settings.font]
  await loadFont(family)
  const bitmap = await createImageBitmap(image)
  const source = document.createElement('canvas')
  source.width = layout.width
  source.height = layout.height
  const sourceContext = source.getContext('2d', { willReadFrequently: true })
  if (!sourceContext) throw new Error('Canvas 2D is not available')
  sourceContext.drawImage(bitmap, 0, 0, layout.width, layout.height)
  bitmap.close()
  if (settings.cleanPaper) {
    const whole = sourceContext.getImageData(0, 0, layout.width, layout.height)
    cleanPaper(whole)
    sourceContext.putImageData(whole, 0, 0)
  }

  const bodySize = medianLineHeight(layout.paragraphs)
  const fontFor = (lineSize: number, size: number) => {
    const weight = bodySize > 0 && lineSize > bodySize * 1.3 ? 700 : 400
    return `${String(weight)} ${String(size)}px ${family}`
  }
  const applyFont = (context: CanvasRenderingContext2D, lineSize: number, size: number) => {
    context.font = fontFor(lineSize, size)
    const base = spacingBase(size, lineSize, bodySize)
    context.letterSpacing = `${String(settings.letterSpacing * base)}px`
    context.wordSpacing = `${String(settings.wordSpacing * base)}px`
  }

  // 1. Plan every paragraph on the original image: its size, its lines, and the space
  //    the page needs to grow by, if any.
  const candidates = layout.paragraphs.flatMap((paragraph) => {
    const text = paragraphText(paragraph).trim()
    if (!text || !isRewritten(paragraph)) return []
    const measured = percentile(
      paragraph.lines.map((line) => line.lineHeight),
      0.5,
    )
    return [{ paragraph, text, measured }]
  })
  // Paragraphs of the same original size are written at the same size.
  const wordCounts = candidates.map((candidate) => candidate.text.split(/\s+/).length)
  const measured = candidates.map((candidate) => candidate.measured)
  const sizes = harmonizeSizes(snapToBody(measured, wordCounts, bodyTextSize(measured)))

  interface Draft {
    paragraph: OcrParagraph
    text: string
    lineSize: number
    target: Box
    placed: boolean
    request: FitRequest
    growth: { y: number; free: number } | null
    /** Largest size this paragraph can be written at. */
    best: number
    /** Free width on the right and left of a single line. */
    extraWidth: number
    extraLeft: number
  }
  const drafts: Draft[] = candidates.map(({ paragraph, text }, index) => {
    const lineSize = sizes[index] ?? 0
    // Only single lines (titles, labels) may grow sideways; body text keeps its column.
    // A text area placed by the reader is used exactly as it is.
    const placed = paragraph.textBox !== undefined
    const target = textBoxOf(paragraph)
    // Single lines may also grow to the left (centred sentences on a worksheet, a label
    // followed by a line to write on), rather than wrap onto the text below them.
    const singleLine = !placed && paragraph.lines.length === 1
    const extraWidth = singleLine
      ? spaceBeside(paragraph, layout, sourceContext, 'right', lineSize)
      : 0
    const extraLeft = singleLine
      ? spaceBeside(paragraph, layout, sourceContext, 'left', lineSize)
      : 0
    const extraHeight = placed ? 0 : spaceBelow(paragraph, layout, sourceContext)
    const request: FitRequest = {
      text,
      width: boxWidth(target) + extraWidth + extraLeft,
      height: boxHeight(target),
      extraHeight,
      fontSize: lineSize,
      minFontSize: Math.max(8, lineSize * 0.55),
      lineSpacing: settings.lineSpacing,
      measure: (value: string, size: number) => {
        applyFont(sourceContext, lineSize, size)
        return sourceContext.measureText(value).width
      },
    }
    const fit = fitParagraph(request)
    const growth =
      settings.keepTextSize && !placed && fit.fontSize < lineSize * 0.98
        ? growthFor(paragraph, layout, sourceContext, extraHeight, lineSize)
        : null
    return {
      paragraph,
      text,
      lineSize,
      target,
      placed,
      request,
      growth,
      best: growth ? lineSize : fit.fontSize,
      extraWidth,
      extraLeft,
    }
  })

  // Within a group of the same size, every paragraph uses the size the most cramped ones can
  // have (text areas placed by the reader do not count), so sizes stay even on the page.
  // A few paragraphs with no room at all (a word squeezed between two others) do not make the
  // whole page smaller: they shrink on their own.
  const bests = new Map<number, number[]>()
  for (const draft of drafts) {
    if (draft.placed) continue
    bests.set(draft.lineSize, [...(bests.get(draft.lineSize) ?? []), draft.best])
  }
  const groupSize = new Map<number, number>()
  for (const [lineSize, values] of bests) groupSize.set(lineSize, percentile(values, CRAMPED_SHARE))

  const plans: Plan[] = []
  const insertions: PageInsertion[] = []
  for (const draft of drafts) {
    const { paragraph, text, lineSize, target, placed, growth, extraWidth, extraLeft } = draft
    const size = Math.min(lineSize, groupSize.get(lineSize) ?? lineSize)
    const request = {
      ...draft.request,
      fontSize: size,
      minFontSize: Math.min(draft.request.minFontSize, size),
    }
    let fit = fitParagraph(request)
    if (growth && fit.fontSize < size * 0.98) {
      const full = fitParagraph({ ...request, minFontSize: size, extraHeight: 1e6 })
      const needed = full.height - (boxHeight(target) + growth.free)
      if (needed > 0) insertions.push({ y: growth.y, height: Math.ceil(needed) })
      fit = { ...full, fits: true }
    }
    if (!fit.fits && !placed && paragraph.lines.length === 1) fit = onOneLine(request, fit)
    const widest = Math.max(0, ...fit.lines.map((line) => request.measure(line, fit.fontSize)))
    const shift = Math.min(extraLeft, Math.max(0, widest - boxWidth(target) - extraWidth))
    plans.push({ paragraph, text, lineSize, target, placed, fit, left: target.x0 - shift })
  }
  insertions.sort((a, b) => a.y - b.y)

  // 2. Copy the original image, opening the added space: each band repeats the row just
  //    above it, so margins and paper texture carry on.
  const added = insertions.reduce((total, insertion) => total + insertion.height, 0)
  // Without added space the page is drawn on the original copy: no full-page copy needed.
  const canvas = added > 0 ? document.createElement('canvas') : source
  if (added > 0) {
    // Setting a canvas size clears it, so only on the new one.
    canvas.width = layout.width
    canvas.height = layout.height + added
  }
  const context = added > 0 ? canvas.getContext('2d', { willReadFrequently: true }) : sourceContext
  if (!context) throw new Error('Canvas 2D is not available')
  let from = 0
  let offset = 0
  for (const insertion of added > 0 ? [...insertions, { y: layout.height, height: 0 }] : []) {
    const rows = insertion.y - from
    if (rows > 0) {
      context.drawImage(source, 0, from, layout.width, rows, 0, from + offset, layout.width, rows)
    }
    if (insertion.height > 0) {
      const row = Math.max(0, insertion.y - 1)
      context.drawImage(
        source,
        0,
        row,
        layout.width,
        1,
        0,
        insertion.y + offset,
        layout.width,
        insertion.height,
      )
    }
    from = insertion.y
    offset += insertion.height
  }

  // 3. Erase the original text and write it again, moved down by the space added above it.
  let overflowing = 0
  for (const { paragraph, lineSize, target, placed, fit, left } of plans) {
    const dy = shiftY(paragraph.box.y0, insertions) - paragraph.box.y0
    const box = paragraph.box
    const pad = Math.max(2, Math.round(lineSize * 0.25))
    const x = Math.max(0, Math.floor(box.x0 - pad))
    const y = Math.max(0, Math.floor(box.y0 - pad + dy))
    const width = Math.min(layout.width, Math.ceil(box.x1 + pad)) - x
    const height = Math.min(canvas.height, Math.ceil(box.y1 + pad + dy)) - y
    if (width <= 0 || height <= 0) continue

    const region = context.getImageData(x, y, width, height)
    const pixels = { data: region.data, width, height }
    const rects = paragraph.lines.map((line) => ({
      x: line.box.x0 - x - 2,
      y: line.box.y0 + dy - y - 2,
      width: boxWidth(line.box) + 4,
      height: boxHeight(line.box) + 4,
    }))
    const ink = inkMask(pixels, rects)
    const erase = dilate(ink, width, height, Math.max(2, Math.round(lineSize * 0.12)))
    const paper = medianColor(pixels, erase, false) ?? [255, 255, 255]
    const textColor =
      settings.textColor === 'original'
        ? rgb(inkColor(pixels, ink, paper) ?? [17, 17, 17])
        : TEXT_COLOR_VALUES[settings.textColor]
    const targetDy = placed ? shiftY(target.y0, insertions) - target.y0 : dy
    if (settings.plainBackground) {
      context.fillStyle =
        settings.paperColor === 'original' ? rgb(paper) : PAPER_COLOR_VALUES[settings.paperColor]
      context.fillRect(x, y, width, height)
      if (placed) {
        context.fillRect(target.x0, target.y0 + targetDy, boxWidth(target), boxHeight(target))
      }
    } else {
      fillMasked(pixels, erase)
      context.putImageData(region, x, y)
    }
    if (!fit.fits) overflowing++

    applyFont(context, lineSize, fit.fontSize)
    context.textBaseline = 'alphabetic'
    // A single line is centred in the height of the original one: a crooked title has a tall
    // box, and its text would otherwise rise to the top of it.
    const centring =
      !placed && fit.lines.length === 1
        ? Math.max(0, (boxHeight(target) - fit.fontSize * 1.2) / 2)
        : 0
    const baseline = (index: number) =>
      target.y0 + targetDy + centring + fit.fontSize * 0.9 + index * fit.lineHeight
    if (settings.plainBackground && fit.lines.length > 0) {
      // Text that grew wider or taller than the original paragraph stays on the plain colour.
      const widest = Math.max(...fit.lines.map((line) => context.measureText(line).width))
      const top = baseline(0) - fit.fontSize * 0.35 - fit.lineHeight / 2
      context.fillStyle =
        settings.paperColor === 'original' ? rgb(paper) : PAPER_COLOR_VALUES[settings.paperColor]
      context.fillRect(
        left - pad,
        Math.min(top, y),
        widest + pad * 2,
        Math.max(fit.lines.length * fit.lineHeight, boxHeight(target)) + pad,
      )
    }
    if (settings.lineStripes) {
      fit.lines.forEach((line, index) => {
        const middle = baseline(index) - fit.fontSize * 0.35
        const bandPad = fit.fontSize * 0.2
        context.fillStyle = STRIPE_COLORS[index % 2] ?? STRIPE_COLORS[0]
        context.fillRect(
          left - bandPad,
          middle - fit.lineHeight / 2,
          context.measureText(line).width + bandPad * 2,
          fit.lineHeight,
        )
      })
    }
    // Colours for decoding (syllables, words, letters), lighter on dark paper.
    const background = settings.plainBackground && settings.paperColor !== 'original' ? null : paper
    const onDark = background !== null && background[0] + background[1] + background[2] < 384
    const tones = onDark ? TONES_ON_DARK : TONES_ON_LIGHT
    fit.lines.forEach((line, index) => {
      let x = left
      for (const segment of colorSegments(line, settings.textColoring)) {
        context.fillStyle = segment.tone === null ? textColor : (tones[segment.tone] ?? textColor)
        context.fillText(segment.text, x, baseline(index))
        x += context.measureText(segment.text).width
      }
    })
  }

  const filters: PageFilters = {
    brightness: settings.brightness,
    contrast: settings.contrast,
    grayscale: settings.grayscale,
    darkPage: settings.darkPage,
    tint: settings.pageTint === 'none' ? null : PAGE_TINT_VALUES[settings.pageTint],
  }
  if (hasFilters(filters)) {
    const whole = context.getImageData(0, 0, canvas.width, canvas.height)
    applyPageFilters(whole, filters)
    context.putImageData(whole, 0, 0)
  }

  return {
    image: await canvasToBlob(scaledDown(canvas, options.maxWidth)),
    overflowing,
    width: canvas.width,
    height: canvas.height,
    insertions,
  }
}

/**
 * Where the page can grow below a paragraph: at a row that crosses no other paragraph (so
 * a column beside it is not cut in two), over plain paper between the paragraph and that
 * row. Returns null when there is no such row.
 */
function growthFor(
  paragraph: OcrParagraph,
  layout: PageLayout,
  context: CanvasRenderingContext2D,
  extraHeight: number,
  lineSize: number,
): { y: number; free: number } | null {
  const { box } = paragraph
  let y = Math.ceil(box.y1 + Math.max(extraHeight, lineSize * 0.3))
  for (let moved = true; moved;) {
    moved = false
    for (const other of layout.paragraphs) {
      if (other !== paragraph && other.box.y0 < y && other.box.y1 > y) {
        y = Math.ceil(other.box.y1 + 1)
        moved = true
      }
    }
  }
  y = Math.min(y, layout.height)
  const free = y - box.y1
  if (!regionIsBlank(context, box.x0, box.y1 + 1, boxWidth(box), free - 1)) return null
  return { y, free }
}
