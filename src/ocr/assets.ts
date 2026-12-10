export const OCR_LANGUAGES = ['fra', 'eng'] as const

/** Where the Tesseract worker, core and language data are loaded from. */
export interface OcrAssetPaths {
  workerPath?: string
  corePath?: string
  langPath?: string
}

/**
 * In production, Tesseract's defaults apply: the worker and core pinned to the
 * installed versions and the language data, all from jsDelivr, a free CDN. That
 * keeps Netlify bandwidth low. Development and tests (or VITE_OCR_ASSETS=local)
 * use the copies made by scripts/copy-ocr-assets.mjs.
 */
export function ocrAssetPaths(): OcrAssetPaths {
  const useLocal = !import.meta.env.PROD || import.meta.env.VITE_OCR_ASSETS === 'local'
  if (!useLocal) return {}
  const base = new URL('tesseract/', new URL(import.meta.env.BASE_URL, window.location.origin))
  return {
    workerPath: new URL('worker.min.js', base).href,
    corePath: new URL('core/', base).href,
    langPath: new URL('lang', base).href,
  }
}
