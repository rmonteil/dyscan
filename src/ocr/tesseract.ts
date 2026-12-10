import Tesseract from 'tesseract.js'
import { deskewImage, normalizeImage, type EncodedImage } from '@/lib/image'
import { cleanPaper } from '@/render/pageFilters'
import { OCR_LANGUAGES, ocrAssetPaths } from './assets'
import { eraseRulings, inkRows, paperLevel, whitenPaper } from './rulings'
import type { Pixels } from '@/render/pixels'
import {
  estimateLineHeight,
  groupLinesIntoParagraphs,
  joinLineFragments,
  splitLine,
  type OcrLine,
  type PageLayout,
} from './layout'

export type ProgressListener = (progress: number) => void

type Line = Tesseract.Line
type Worker = Tesseract.Worker

let workerPromise: Promise<Worker> | null = null
let currentListener: ProgressListener | null = null

/** One shared worker: loading the model takes a few seconds, recognising a page much less. */
function getWorker(): Promise<Worker> {
  workerPromise ??= Tesseract.createWorker([...OCR_LANGUAGES], Tesseract.OEM.LSTM_ONLY, {
    ...ocrAssetPaths(),
    logger: (message) => {
      if (message.status === 'recognizing text') currentListener?.(message.progress)
    },
  })
    .then(async (worker) => {
      // Tesseract.js reads a page as one uniform block by default: on a worksheet, a slightly
      // crooked title or a table then gets its words mixed with the lines above and below.
      // The automatic layout analysis finds the blocks and columns of the page first.
      await worker.setParameters({ tessedit_pageseg_mode: Tesseract.PSM.AUTO })
      return worker
    })
    .catch((error: unknown) => {
      workerPromise = null
      throw error
    })
  return workerPromise
}

/** Starts downloading the OCR model ahead of time. */
export function warmUpOcr(): void {
  void getWorker().catch(() => undefined)
}

function toOcrLine(line: Line, prepared: PreparedImage): OcrLine {
  const { pixels, paper } = prepared
  const words = line.words.map((word) => {
    const rows = pixels && paper ? inkRows(pixels, word.bbox, paper) : word.bbox
    return {
      text: word.text,
      box: { ...word.bbox, y0: rows.y0, y1: rows.y1 },
      confidence: word.confidence,
    }
  })
  const box =
    words.length > 0
      ? {
          ...line.bbox,
          y0: Math.min(...words.map((word) => word.box.y0)),
          y1: Math.max(...words.map((word) => word.box.y1)),
        }
      : { ...line.bbox }
  return {
    text: line.text.trim(),
    box,
    lineHeight: estimateLineHeight(
      words.map((word) => word.box.y1 - word.box.y0),
      box.y1 - box.y0,
      words.map((word) => word.text),
    ),
    confidence: line.confidence,
    words,
  }
}

/** Words that are clearly read: confident, with at least three letters. */
export function clearWordCount(layout: PageLayout): number {
  return layout.paragraphs
    .flatMap((paragraph) => paragraph.lines.flatMap((line) => line.words))
    .filter((word) => word.confidence >= 70 && /\p{L}{3,}/u.test(word.text)).length
}

/** Fewer clear words than this suggests the page was photographed sideways or upside down. */
const FEW_CLEAR_WORDS = 15
const TURNS = [90, 270, 180] as const

export interface OcrResult {
  layout: PageLayout
  /** The page turned the right way up or levelled, when it was photographed sideways, upside down or crooked. */
  turned?: EncodedImage
}

/**
 * Recognises the text of a page image, with the position of every line and word. When little
 * text is found, the page is also tried turned a quarter, three quarters and half a turn, and
 * the turn that reads best is kept.
 */
export async function recognizeWithTesseract(
  image: Blob,
  size: { width: number; height: number },
  onProgress?: ProgressListener,
): Promise<OcrResult> {
  const progress = onProgress ?? (() => undefined)
  // A photo taken a little crooked is levelled first: straight lines read better and are
  // rewritten straight.
  const level = await deskewImage(image).catch(() => null)
  if (level) {
    image = level.blob
    size = level
  }
  const layout = await recognizeImage(image, size, (value) => {
    progress(value * 0.97)
  })
  let best: OcrResult = level ? { layout, turned: level } : { layout }
  let bestScore = clearWordCount(layout)
  if (bestScore < FEW_CLEAR_WORDS) {
    for (const [index, turn] of TURNS.entries()) {
      const turned = await normalizeImage(image, turn)
      const candidate = await recognizeImage(turned.blob, turned, () => undefined)
      const score = clearWordCount(candidate)
      progress(0.97 + ((index + 1) / TURNS.length) * 0.03)
      if (score > bestScore * 1.5 + 5) {
        best = { layout: candidate, turned }
        bestScore = score
      }
      if (bestScore >= FEW_CLEAR_WORDS * 2) break
    }
  }
  progress(1)
  return best
}

/**
 * Prepares a photo for reading. Shadows and uneven lighting are evened out (Tesseract
 * separates ink from paper with one threshold for the whole page, which loses the text in the
 * shaded part of a photo), table borders and boxes are erased (they are read as letters and
 * merge table rows with the text around them), and text showing through from the back of the
 * sheet is whitened. Only the copy that is read changes: the page image keeps its rulings.
 */
interface PreparedImage {
  input: HTMLCanvasElement | Blob
  /** The pixels read, with the paper's luminance, when the photo could be prepared. */
  pixels?: Pixels
  paper?: number
}

async function prepareForOcr(image: Blob): Promise<PreparedImage> {
  try {
    const bitmap = await createImageBitmap(image)
    const canvas = document.createElement('canvas')
    canvas.width = bitmap.width
    canvas.height = bitmap.height
    const context = canvas.getContext('2d', { willReadFrequently: true })
    if (!context) return { input: image }
    context.drawImage(bitmap, 0, 0)
    bitmap.close()
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height)
    cleanPaper(pixels)
    const paper = paperLevel(pixels)
    eraseRulings(pixels, paper)
    whitenPaper(pixels, paper)
    context.putImageData(pixels, 0, 0)
    return { input: canvas, pixels, paper }
  } catch {
    return { input: image }
  }
}

async function recognizeImage(
  image: Blob,
  size: { width: number; height: number },
  onProgress: ProgressListener,
): Promise<PageLayout> {
  const worker = await getWorker()
  currentListener = onProgress
  try {
    const prepared = await prepareForOcr(image)
    const { data } = await worker.recognize(prepared.input, {}, { blocks: true })
    const read = (data.blocks ?? []).flatMap((block) =>
      block.paragraphs.map((paragraph) => paragraph.lines.map((line) => toOcrLine(line, prepared))),
    )
    const paragraphs = joinLineFragments(read).flatMap((lines) =>
      groupLinesIntoParagraphs(lines.flatMap(splitLine).filter((line) => line.text.length > 0)),
    )
    return { source: 'tesseract', width: size.width, height: size.height, paragraphs }
  } finally {
    currentListener = null
  }
}
