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

    const values: number[] = []
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) values.push(luminance(pixels.data, (y * pixels.width + x) * 4))
    }
    const median = percentile(values, 0.5)
    const dark = percentile(values, 0.05)
    const light = percentile(values, 0.95)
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
  const samples: { light: number; offset: number }[] = []
  for (let i = 0; i < ink.length; i++) {
    if (ink[i]) samples.push({ light: luminance(pixels.data, i * 4), offset: i * 4 })
  }
  if (samples.length === 0) return null
  const darkText = samples.reduce((total, s) => total + s.light, 0) / samples.length < paperLight
  samples.sort((a, b) => (darkText ? a.light - b.light : b.light - a.light))
  const core = samples.slice(0, Math.max(1, Math.ceil(samples.length / 3)))
  const channel = (c: number) =>
    percentile(
      core.map((s) => pixels.data[s.offset + c] ?? 0),
      0.5,
    )
  return [channel(0), channel(1), channel(2)]
}

/** True when a region is plain paper: no text, picture or edge in it. */
export function isBlank(pixels: Pixels): boolean {
  const values: number[] = []
  // Sampling every other pixel is enough and twice as fast.
  for (let i = 0; i < pixels.width * pixels.height; i += 2)
    values.push(luminance(pixels.data, i * 4))
  if (values.length === 0) return true
  return percentile(values, 0.98) - percentile(values, 0.02) < 40
}

/** Median colour of the pixels selected (or not selected) by the mask. */
export function medianColor(pixels: Pixels, mask: Uint8Array, selected: boolean): Rgb | null {
  const channels: [number[], number[], number[]] = [[], [], []]
  for (let i = 0; i < mask.length; i++) {
    if (Boolean(mask[i]) !== selected) continue
    channels[0].push(pixels.data[i * 4] ?? 0)
    channels[1].push(pixels.data[i * 4 + 1] ?? 0)
    channels[2].push(pixels.data[i * 4 + 2] ?? 0)
  }
  if (channels[0].length === 0) return null
  return [percentile(channels[0], 0.5), percentile(channels[1], 0.5), percentile(channels[2], 0.5)]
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
