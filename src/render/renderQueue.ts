import type { RenderedPage } from './renderPage'

/**
 * Pages already drawn, kept while the app is open: going back to a document, a page, or
 * to settings used before shows it at once instead of drawing it again. Keyed by the page
 * image and a string naming everything else the drawing depends on.
 */
const MAX_CACHED = 40
const drawnPages = new WeakMap<Blob, Map<string, RenderedPage>>()
const cacheOrder: { image: WeakRef<Blob>; key: string }[] = []

export function cachedPage(image: Blob, key: string): RenderedPage | undefined {
  return drawnPages.get(image)?.get(key)
}

export function rememberPage(image: Blob, key: string, drawn: RenderedPage): void {
  let entries = drawnPages.get(image)
  if (!entries) {
    entries = new Map()
    drawnPages.set(image, entries)
  }
  entries.set(key, drawn)
  cacheOrder.push({ image: new WeakRef(image), key })
  while (cacheOrder.length > MAX_CACHED) {
    const oldest = cacheOrder.shift()
    const oldImage = oldest?.image.deref()
    if (oldest && oldImage) drawnPages.get(oldImage)?.delete(oldest.key)
  }
}

interface Waiter {
  visible: () => boolean
  start: () => void
}

const waiting: Waiter[] = []
let running = false

function next(): void {
  if (running || waiting.length === 0) return
  // Pages on screen first, in the order they asked; the others after.
  const index = Math.max(
    0,
    waiting.findIndex((waiter) => waiter.visible()),
  )
  const [waiter] = waiting.splice(index, 1)
  if (!waiter) return
  running = true
  waiter.start()
}

/**
 * Waits for this page's turn to be drawn. Drawing a page keeps the browser busy, so pages
 * are drawn one at a time, those on screen first. Call the returned function when done.
 */
export function renderTurn(visible: () => boolean): Promise<() => void> {
  return new Promise((resolve) => {
    waiting.push({
      visible,
      start: () => {
        let released = false
        resolve(() => {
          if (released) return
          released = true
          running = false
          next()
        })
      },
    })
    next()
  })
}
