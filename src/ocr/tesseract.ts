import Tesseract from 'tesseract.js'
import { deskewImage, normalizeImage, type EncodedImage } from '@/lib/image'
import { cleanPaper } from '@/render/pageFilters'
import { OCR_LANGUAGES, ocrAssetPaths } from './assets'
import {
  estimateLineHeight,
  groupLinesIntoParagraphs,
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
  }).catch((error: unknown) => {
    workerPromise = null
    throw error
  })
  return workerPromise
}

/** Starts downloading the OCR model ahead of time. */
export function warmUpOcr(): void {
  void getWorker().catch(() => undefined)
}

function toOcrLine(line: Line): OcrLine {
  return {
    text: line.text.trim(),
    box: { ...line.bbox },
    lineHeight: estimateLineHeight(
      line.words.map((word) => word.bbox.y1 - word.bbox.y0),
      line.bbox.y1 - line.bbox.y0,
    ),
    confidence: line.confidence,
    words: line.words.map((word) => ({
      text: word.text,
      box: { ...word.bbox },
      confidence: word.confidence,
    })),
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
 * Evens out shadows and uneven lighting before reading: Tesseract separates ink from paper
 * with one threshold for the whole page, which loses the text in the shaded part of a photo.
 */
async function prepareForOcr(image: Blob): Promise<HTMLCanvasElement | Blob> {
  try {
    const bitmap = await createImageBitmap(image)
    const canvas = document.createElement('canvas')
    canvas.width = bitmap.width
    canvas.height = bitmap.height
    const context = canvas.getContext('2d', { willReadFrequently: true })
    if (!context) return image
    context.drawImage(bitmap, 0, 0)
    bitmap.close()
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height)
    cleanPaper(pixels)
    context.putImageData(pixels, 0, 0)
    return canvas
  } catch {
    return image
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
    const { data } = await worker.recognize(await prepareForOcr(image), {}, { blocks: true })
    const paragraphs = (data.blocks ?? []).flatMap((block) =>
      block.paragraphs.flatMap((paragraph) =>
        groupLinesIntoParagraphs(
          paragraph.lines
            .map(toOcrLine)
            .flatMap(splitLine)
            .filter((line) => line.text.length > 0),
        ),
      ),
    )
    return { source: 'tesseract', width: size.width, height: size.height, paragraphs }
  } finally {
    currentListener = null
  }
}
