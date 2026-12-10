import type { Pixels } from './pixels'

/**
 * Whole-page filters, applied to the rendered page so the screen, the PDF and the print
 * all look the same. Everything runs on the device, on plain pixel arrays.
 */
export interface PageFilters {
  /** From -0.5 (darker) to 0.5 (lighter). */
  brightness: number
  /** From -0.5 (softer) to 0.5 (stronger). */
  contrast: number
  grayscale: boolean
  /** Dark page: light paper turns dark and dark ink turns light, colours keep their hue. */
  darkPage: boolean
  /** Coloured overlay, as a coloured reading sheet would give: an RGB colour, or null. */
  tint: readonly [number, number, number] | null
}

/** Darkest and lightest colours of a dark page: #1f2330 paper and #ede6d6 text. */
const DARK_FLOOR = [31, 35, 48] as const
const DARK_RANGE = [237 - 31, 230 - 35, 214 - 48] as const

/** How strongly the tint colours the page, as a transparent coloured sheet would. */
const TINT_STRENGTH = 0.55

export function hasFilters(filters: PageFilters): boolean {
  return (
    filters.brightness !== 0 ||
    filters.contrast !== 0 ||
    filters.grayscale ||
    filters.darkPage ||
    filters.tint !== null
  )
}

/** Applies brightness, contrast, grey levels and tint, in place. */
export function applyPageFilters(pixels: Pixels, filters: PageFilters): void {
  if (!hasFilters(filters)) return
  const { data } = pixels
  const lighten = filters.brightness * 255
  const gain = filters.contrast >= 0 ? 1 + filters.contrast * 2 : 1 + filters.contrast
  const tint = filters.tint?.map((value) => 1 - TINT_STRENGTH + (TINT_STRENGTH * value) / 255)
  for (let offset = 0; offset < data.length; offset += 4) {
    let r = data[offset] ?? 0
    let g = data[offset + 1] ?? 0
    let b = data[offset + 2] ?? 0
    if (filters.grayscale) {
      const grey = 0.299 * r + 0.587 * g + 0.114 * b
      r = grey
      g = grey
      b = grey
    }
    if (filters.darkPage) {
      // Flip the lightness only (keeping each colour's offset from grey, so its hue), then
      // map white to a soft dark blue rather than pure black (BDA: avoid pure black/white).
      const shift = 255 - 2 * (0.299 * r + 0.587 * g + 0.114 * b)
      r = DARK_FLOOR[0] + (Math.min(255, Math.max(0, r + shift)) * DARK_RANGE[0]) / 255
      g = DARK_FLOOR[1] + (Math.min(255, Math.max(0, g + shift)) * DARK_RANGE[1]) / 255
      b = DARK_FLOOR[2] + (Math.min(255, Math.max(0, b + shift)) * DARK_RANGE[2]) / 255
    }
    r = (r - 128) * gain + 128 + lighten
    g = (g - 128) * gain + 128 + lighten
    b = (b - 128) * gain + 128 + lighten
    if (tint) {
      r *= tint[0] ?? 1
      g *= tint[1] ?? 1
      b *= tint[2] ?? 1
    }
    // Uint8ClampedArray rounds and clamps to 0-255.
    data[offset] = r
    data[offset + 1] = g
    data[offset + 2] = b
  }
}

/**
 * "Scan" cleaning: removes shadows, uneven lighting and yellowed paper by dividing each pixel
 * by an estimate of the paper under it. The paper is the brightest colour around each point
 * (ink is darker), measured on a coarse grid and smoothed, so the text itself is kept.
 */
export function cleanPaper(pixels: Pixels): void {
  const { data, width, height } = pixels
  if (width < 2 || height < 2) return
  const cell = Math.max(8, Math.round(Math.max(width, height) / 48))
  const columns = Math.ceil(width / cell)
  const rows = Math.ceil(height / cell)
  const grid = new Float32Array(columns * rows * 3)

  // 1. Brightest colour of each cell (a high percentile would be safer against glare, the
  //    maximum of the per-cell luminance is a good and fast enough estimate).
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      let best = -1
      let bestOffset = 0
      const yEnd = Math.min(height, (row + 1) * cell)
      const xEnd = Math.min(width, (column + 1) * cell)
      for (let y = row * cell; y < yEnd; y += 2) {
        for (let x = column * cell; x < xEnd; x += 2) {
          const offset = (y * width + x) * 4
          const value = (data[offset] ?? 0) + (data[offset + 1] ?? 0) + (data[offset + 2] ?? 0)
          if (value > best) {
            best = value
            bestOffset = offset
          }
        }
      }
      const index = (row * columns + column) * 3
      grid[index] = data[bestOffset] ?? 255
      grid[index + 1] = data[bestOffset + 1] ?? 255
      grid[index + 2] = data[bestOffset + 2] ?? 255
    }
  }

  // Cells much darker than the page's usual paper are pictures or dark areas, not shadows:
  // they get the usual paper colour, so a photo on the page is not washed out.
  const levels = Array.from({ length: columns * rows }, (_, index) => {
    const at = index * 3
    return (grid[at] ?? 0) + (grid[at + 1] ?? 0) + (grid[at + 2] ?? 0)
  })
  const sorted = [...levels].sort((a, b) => a - b)
  const medianIndex = levels.indexOf(sorted[Math.floor(sorted.length / 2)] ?? 0)
  const usual = [
    grid[medianIndex * 3] ?? 255,
    grid[medianIndex * 3 + 1] ?? 255,
    grid[medianIndex * 3 + 2] ?? 255,
  ]
  const usualLevel = sorted[Math.floor(sorted.length / 2)] ?? 765
  levels.forEach((level, index) => {
    if (level < usualLevel * 0.55) {
      grid[index * 3] = usual[0] ?? 255
      grid[index * 3 + 1] = usual[1] ?? 255
      grid[index * 3 + 2] = usual[2] ?? 255
    }
  })

  // 2. Cells full of ink (a photo, a dark title) are darker than the paper around them:
  //    take the brightest neighbour, then smooth with the neighbours' average.
  const dilated = neighbourhood(grid, columns, rows, Math.max)
  const smooth = neighbourhood(dilated, columns, rows, null)

  // 3. Divide every pixel by the paper colour, interpolated between cell centres.
  for (let y = 0; y < height; y++) {
    const gy = Math.min(rows - 1, Math.max(0, y / cell - 0.5))
    const r0 = Math.floor(gy)
    const r1 = Math.min(rows - 1, r0 + 1)
    const fy = gy - r0
    for (let x = 0; x < width; x++) {
      const gx = Math.min(columns - 1, Math.max(0, x / cell - 0.5))
      const c0 = Math.floor(gx)
      const c1 = Math.min(columns - 1, c0 + 1)
      const fx = gx - c0
      const offset = (y * width + x) * 4
      const i00 = (r0 * columns + c0) * 3
      const i01 = (r0 * columns + c1) * 3
      const i10 = (r1 * columns + c0) * 3
      const i11 = (r1 * columns + c1) * 3
      const w00 = (1 - fx) * (1 - fy)
      const w01 = fx * (1 - fy)
      const w10 = (1 - fx) * fy
      const w11 = fx * fy
      for (let channel = 0; channel < 3; channel++) {
        const paper =
          (smooth[i00 + channel] ?? 255) * w00 +
          (smooth[i01 + channel] ?? 255) * w01 +
          (smooth[i10 + channel] ?? 255) * w10 +
          (smooth[i11 + channel] ?? 255) * w11
        const value = data[offset + channel] ?? 0
        data[offset + channel] = paper > 16 ? (value / paper) * 255 : value
      }
    }
  }
}

/** 3x3 neighbourhood of every cell: the maximum when `pick` is Math.max, else the average. */
function neighbourhood(
  grid: Float32Array,
  columns: number,
  rows: number,
  pick: ((...values: number[]) => number) | null,
): Float32Array {
  const out = new Float32Array(grid.length)
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      for (let channel = 0; channel < 3; channel++) {
        const values: number[] = []
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const r = row + dy
            const c = column + dx
            if (r >= 0 && r < rows && c >= 0 && c < columns) {
              values.push(grid[(r * columns + c) * 3 + channel] ?? 0)
            }
          }
        }
        out[(row * columns + column) * 3 + channel] = pick
          ? pick(...values)
          : values.reduce((sum, value) => sum + value, 0) / values.length
      }
    }
  }
  return out
}
