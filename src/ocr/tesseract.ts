import Tesseract from 'tesseract.js'
import { OCR_LANGUAGES, ocrAssetPaths } from './assets'
import {
  estimateLineHeight,
  groupLinesIntoParagraphs,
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

/** Recognises the text of a page image, with the position of every line and word. */
export async function recognizeWithTesseract(
  image: Blob,
  size: { width: number; height: number },
  onProgress?: ProgressListener,
): Promise<PageLayout> {
  const worker = await getWorker()
  currentListener = onProgress ?? null
  try {
    const { data } = await worker.recognize(image, {}, { blocks: true })
    const paragraphs = (data.blocks ?? []).flatMap((block) =>
      block.paragraphs.flatMap((paragraph) =>
        groupLinesIntoParagraphs(
          paragraph.lines.map(toOcrLine).filter((line) => line.text.length > 0),
        ),
      ),
    )
    return { source: 'tesseract', width: size.width, height: size.height, paragraphs }
  } finally {
    currentListener = null
  }
}
