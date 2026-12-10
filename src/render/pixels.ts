/** RGBA pixels of a rectangular region, as in ImageData. */
export interface Pixels {
  data: Uint8ClampedArray
  width: number
  height: number
}

export interface Rect {
  x: number
  y: number
  width: number
  height: number
}

export type Rgb = [number, number, number]

export function luminance(data: Uint8ClampedArray, offset: number): number {
  return (
    0.299 * (data[offset] ?? 0) + 0.587 * (data[offset + 1] ?? 0) + 0.114 * (data[offset + 2] ?? 0)
  )
}

/** Value below which `share` of the values fall (0 to 1). */
export function percentile(values: ArrayLike<number>, share: number): number {
  if (values.length === 0) return 0
  const sorted = Array.from(values).sort((a, b) => a - b)
  const index = Math.min(sorted.length - 1, Math.max(0, Math.round(share * (sorted.length - 1))))
  return sorted[index] ?? 0
}

/** Counts of byte values (0 to 255), to read percentiles in linear time instead of sorting. */
export class Histogram {
  readonly counts = new Uint32Array(256)
  total = 0

  add(value: number): void {
    const bin = Math.min(255, Math.max(0, Math.round(value)))
    this.counts[bin] = (this.counts[bin] ?? 0) + 1
    this.total++
  }

  /** Value below which `share` of the values fall (0 to 1), as {@link percentile} gives it. */
  percentile(share: number): number {
    if (this.total === 0) return 0
    const rank = Math.min(this.total - 1, Math.max(0, Math.round(share * (this.total - 1))))
    let seen = 0
    for (let value = 0; value < 256; value++) {
      seen += this.counts[value] ?? 0
      if (seen > rank) return value
    }
    return 255
  }
}

/**
 * Marks the ink of the text inside `rects` (coordinates in the region): pixels
 * clearly darker than the local paper, measured separately in each rectangle so
 * shadows and coloured backgrounds are handled. Light text on a dark background
 * is detected too.
 */
export function inkMask(pixels: Pixels, rects: readonly Rect[]): Uint8Array {
  const mask = new Uint8Array(pixels.width * pixels.height)
  for (const rect of rects) {
    const x0 = Math.max(0, Math.floor(rect.x))
    const y0 = Math.max(0, Math.floor(rect.y))
    const x1 = Math.min(pixels.width, Math.ceil(rect.x + rect.width))
    const y1 = Math.min(pixels.height, Math.ceil(rect.y + rect.height))
    if (x1 <= x0 || y1 <= y0) continue

    const values = new Float32Array((x1 - x0) * (y1 - y0))
    const histogram = new Histogram()
    let filled = 0
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const value = luminance(pixels.data, (y * pixels.width + x) * 4)
        values[filled++] = value
        histogram.add(value)
      }
    }
    const median = histogram.percentile(0.5)
    const dark = histogram.percentile(0.05)
    const light = histogram.percentile(0.95)
    // Most of a text line is background: the ink is on the side away from the median.
    const darkText = median - dark >= light - median
    const contrast = darkText ? median - dark : light - median
    if (contrast < 25) continue
    const threshold = darkText ? median - contrast * 0.2 : median + contrast * 0.2

    let index = 0
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const value = values[index++] ?? median
        if (darkText ? value < threshold : value > threshold) mask[y * pixels.width + x] = 1
      }
    }
  }
  return mask
}

/** Grows the marked area by `radius` pixels in every direction (square neighbourhood). */
export function dilate(
  mask: Uint8Array,
  width: number,
  height: number,
  radius: number,
): Uint8Array {
  if (radius <= 0) return mask.slice()
  const horizontal = new Uint8Array(mask.length)
  for (let y = 0; y < height; y++) {
    let lastMarked = -Infinity
    for (let x = 0; x < width; x++) {
      if (mask[y * width + x]) lastMarked = x
      if (x - lastMarked <= radius) horizontal[y * width + x] = 1
    }
    lastMarked = Infinity
    for (let x = width - 1; x >= 0; x--) {
      if (mask[y * width + x]) lastMarked = x
      if (lastMarked - x <= radius) horizontal[y * width + x] = 1
    }
  }
  const result = new Uint8Array(mask.length)
  for (let x = 0; x < width; x++) {
    let lastMarked = -Infinity
    for (let y = 0; y < height; y++) {
      if (horizontal[y * width + x]) lastMarked = y
      if (y - lastMarked <= radius) result[y * width + x] = 1
    }
    lastMarked = Infinity
    for (let y = height - 1; y >= 0; y--) {
      if (horizontal[y * width + x]) lastMarked = y
      if (lastMarked - y <= radius) result[y * width + x] = 1
    }
  }
  return result
}

/** Colour of the text: the median of the darkest (or, for light text, lightest) third of its ink. */
export function inkColor(pixels: Pixels, ink: Uint8Array, paper: Rgb): Rgb | null {
  const paperLight = 0.299 * paper[0] + 0.587 * paper[1] + 0.114 * paper[2]
  const lightness = new Histogram()
  let sum = 0
  for (let i = 0; i < ink.length; i++) {
    if (!ink[i]) continue
    const light = luminance(pixels.data, i * 4)
    lightness.add(light)
    sum += light
  }
  if (lightness.total === 0) return null
  const darkText = sum / lightness.total < paperLight
  // The darkest (or lightest) third of the ink: its pixels up to a lightness cut.
  const cut = lightness.percentile(darkText ? 1 / 3 : 2 / 3)
  const channels = [new Histogram(), new Histogram(), new Histogram()] as const
  for (let i = 0; i < ink.length; i++) {
    if (!ink[i]) continue
    const light = Math.round(luminance(pixels.data, i * 4))
    if (darkText ? light > cut : light < cut) continue
    channels[0].add(pixels.data[i * 4] ?? 0)
    channels[1].add(pixels.data[i * 4 + 1] ?? 0)
    channels[2].add(pixels.data[i * 4 + 2] ?? 0)
  }
  return [channels[0].percentile(0.5), channels[1].percentile(0.5), channels[2].percentile(0.5)]
}

/**
 * True when a region is plain paper: no text, picture or edge in it. Faint marks, such as text
 * showing through from the back of a thin sheet, count as paper: text can be written over them.
 */
export function isBlank(pixels: Pixels): boolean {
  const values = new Histogram()
  // Sampling every other pixel is enough and twice as fast.
  for (let i = 0; i < pixels.width * pixels.height; i += 2)
    values.add(luminance(pixels.data, i * 4))
  if (values.total === 0) return true
  const range = values.percentile(0.98) - values.percentile(0.02)
  if (range < 40) return true
  // Ink is much darker than the paper; a mark showing through is only a little darker.
  const ink = values.percentile(0.5) * 0.7
  return range < 100 && values.percentile(0.003) > ink
}

/** Median colour of the pixels selected (or not selected) by the mask. */
export function medianColor(pixels: Pixels, mask: Uint8Array, selected: boolean): Rgb | null {
  const channels = [new Histogram(), new Histogram(), new Histogram()] as const
  for (let i = 0; i < mask.length; i++) {
    if (Boolean(mask[i]) !== selected) continue
    channels[0].add(pixels.data[i * 4] ?? 0)
    channels[1].add(pixels.data[i * 4 + 1] ?? 0)
    channels[2].add(pixels.data[i * 4 + 2] ?? 0)
  }
  if (channels[0].total === 0) return null
  return [channels[0].percentile(0.5), channels[1].percentile(0.5), channels[2].percentile(0.5)]
}

/**
 * Fills the masked pixels from their surroundings with a push-pull pyramid:
 * known pixels are averaged into coarser levels, then holes take the colour of
 * the coarsest level that has data there. Smooth, fast, and good for paper.
 */
export function fillMasked(pixels: Pixels, mask: Uint8Array): void {
  type Level = { width: number; height: number; color: Float32Array; weight: Float32Array }
  const base: Level = {
    width: pixels.width,
    height: pixels.height,
    color: new Float32Array(pixels.width * pixels.height * 3),
    weight: new Float32Array(pixels.width * pixels.height),
  }
  for (let i = 0; i < mask.length; i++) {
    if (mask[i]) continue
    base.weight[i] = 1
    base.color[i * 3] = pixels.data[i * 4] ?? 0
    base.color[i * 3 + 1] = pixels.data[i * 4 + 1] ?? 0
    base.color[i * 3 + 2] = pixels.data[i * 4 + 2] ?? 0
  }

  const levels: Level[] = [base]
  let current = base
  while (current.width > 1 || current.height > 1) {
    const width = Math.ceil(current.width / 2)
    const height = Math.ceil(current.height / 2)
    const next: Level = {
      width,
      height,
      color: new Float32Array(width * height * 3),
      weight: new Float32Array(width * height),
    }
    for (let y = 0; y < current.height; y++) {
      for (let x = 0; x < current.width; x++) {
        const from = y * current.width + x
        const w = current.weight[from] ?? 0
        if (w === 0) continue
        const to = (y >> 1) * width + (x >> 1)
        next.weight[to] = (next.weight[to] ?? 0) + w
        for (let c = 0; c < 3; c++) {
          next.color[to * 3 + c] =
            (next.color[to * 3 + c] ?? 0) + (current.color[from * 3 + c] ?? 0)
        }
      }
    }
    levels.push(next)
    current = next
  }

  // Pull: fill each level's holes from the level above, coarsest first.
  for (let k = levels.length - 2; k >= 0; k--) {
    const level = levels[k]
    const coarse = levels[k + 1]
    if (!level || !coarse) continue
    for (let y = 0; y < level.height; y++) {
      for (let x = 0; x < level.width; x++) {
        const i = y * level.width + x
        if ((level.weight[i] ?? 0) > 0) continue
        const j = (y >> 1) * coarse.width + (x >> 1)
        const cw = coarse.weight[j] ?? 0
        if (cw === 0) continue
        // Store a normalised colour with weight 1.
        level.weight[i] = 1
        for (let c = 0; c < 3; c++) level.color[i * 3 + c] = (coarse.color[j * 3 + c] ?? 0) / cw
      }
    }
    // Normalise coarse sums at this level for the next step down.
    for (let i = 0; i < level.width * level.height; i++) {
      const w = level.weight[i] ?? 0
      if (w > 0 && w !== 1) {
        for (let c = 0; c < 3; c++) level.color[i * 3 + c] = (level.color[i * 3 + c] ?? 0) / w
        level.weight[i] = 1
      }
    }
  }

  for (let i = 0; i < mask.length; i++) {
    if (!mask[i]) continue
    pixels.data[i * 4] = base.color[i * 3] ?? 0
    pixels.data[i * 4 + 1] = base.color[i * 3 + 1] ?? 0
    pixels.data[i * 4 + 2] = base.color[i * 3 + 2] ?? 0
  }
}

/**
 * Number of columns, counted from the left edge (or the right one), before the first one with
 * ink in it: the free paper beside a word, up to a table border, a dotted line or other text.
 * Faint marks, such as text showing through from the back, are not ink.
 */
export function freeColumns(pixels: Pixels, fromRight = false): number {
  const { data, width, height } = pixels
  const values = new Histogram()
  for (let i = 0; i < width * height; i += 3) values.add(luminance(data, i * 4))
  if (values.total === 0) return width
  const ink = values.percentile(0.5) * 0.7
  for (let step = 0; step < width; step++) {
    const x = fromRight ? width - 1 - step : step
    for (let y = 0; y < height; y++) {
      if (luminance(data, (y * width + x) * 4) < ink) return step
    }
  }
  return width
}
