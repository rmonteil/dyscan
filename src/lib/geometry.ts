import type { Pixels } from '@/render/pixels'

/** A point, as fractions (0 to 1) of the image's width and height. */
export interface Point {
  x: number
  y: number
}

/** The corners of a sheet of paper in a photo, clockwise from the top left. */
export type Quad = [Point, Point, Point, Point]

export const FULL_QUAD: Quad = [
  { x: 0, y: 0 },
  { x: 1, y: 0 },
  { x: 1, y: 1 },
  { x: 0, y: 1 },
]

/** Row-major 3x3 matrix mapping (x, y, 1) to homogeneous coordinates. */
export type Homography = [number, number, number, number, number, number, number, number, number]

/** Solves a square linear system by Gaussian elimination with partial pivoting. */
function solve(matrix: number[][], vector: number[]): number[] | null {
  const n = vector.length
  const a = matrix.map((row, index) => [...row, vector[index] ?? 0])
  for (let column = 0; column < n; column++) {
    let pivot = column
    for (let row = column + 1; row < n; row++) {
      if (Math.abs(a[row]?.[column] ?? 0) > Math.abs(a[pivot]?.[column] ?? 0)) pivot = row
    }
    const pivotRow = a[pivot]
    if (!pivotRow || Math.abs(pivotRow[column] ?? 0) < 1e-12) return null
    ;[a[column], a[pivot]] = [pivotRow, a[column] ?? pivotRow]
    const top = a[column] ?? pivotRow
    for (let row = 0; row < n; row++) {
      const current = a[row]
      if (row === column || !current) continue
      const factor = (current[column] ?? 0) / (top[column] ?? 1)
      for (let k = column; k <= n; k++) current[k] = (current[k] ?? 0) - factor * (top[k] ?? 0)
    }
  }
  return a.map((row, index) => (row[n] ?? 0) / (row[index] ?? 1))
}

/** The homography taking each of the four `from` points to the matching `to` point. */
export function homography(from: readonly Point[], to: readonly Point[]): Homography | null {
  const rows: number[][] = []
  const values: number[] = []
  for (let index = 0; index < 4; index++) {
    const { x, y } = from[index] ?? { x: 0, y: 0 }
    const { x: u, y: v } = to[index] ?? { x: 0, y: 0 }
    rows.push([x, y, 1, 0, 0, 0, -u * x, -u * y])
    values.push(u)
    rows.push([0, 0, 0, x, y, 1, -v * x, -v * y])
    values.push(v)
  }
  const h = solve(rows, values)
  if (!h) return null
  return [h[0] ?? 0, h[1] ?? 0, h[2] ?? 0, h[3] ?? 0, h[4] ?? 0, h[5] ?? 0, h[6] ?? 0, h[7] ?? 0, 1]
}

export function project(h: Homography, x: number, y: number): Point {
  const w = h[6] * x + h[7] * y + h[8]
  return { x: (h[0] * x + h[1] * y + h[2]) / w, y: (h[3] * x + h[4] * y + h[5]) / w }
}

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)

/** Size of the flattened sheet, in pixels, from its corners in an image of the given size. */
export function flattenedSize(
  quad: Quad,
  size: { width: number; height: number },
  maxSide: number,
): { width: number; height: number } {
  const corners = quad.map((point) => ({ x: point.x * size.width, y: point.y * size.height }))
  const [a, b, c, d] = corners as [Point, Point, Point, Point]
  let width = Math.max(distance(a, b), distance(d, c))
  let height = Math.max(distance(a, d), distance(b, c))
  const scale = Math.min(1, maxSide / Math.max(width, height))
  width = Math.max(1, Math.round(width * scale))
  height = Math.max(1, Math.round(height * scale))
  return { width, height }
}

/**
 * Flattens the sheet whose corners are `quad` (fractions of the source) into a rectangle of
 * `size` pixels: each output pixel is read from the source through the inverse homography,
 * with bilinear interpolation.
 */
export function warpQuad(
  source: Pixels,
  quad: Quad,
  size: { width: number; height: number },
): Pixels | null {
  const to = quad.map((point) => ({ x: point.x * source.width, y: point.y * source.height }))
  const from = [
    { x: 0, y: 0 },
    { x: size.width, y: 0 },
    { x: size.width, y: size.height },
    { x: 0, y: size.height },
  ]
  const h = homography(from, to)
  if (!h) return null
  const out = new Uint8ClampedArray(size.width * size.height * 4)
  const { data, width, height } = source
  for (let y = 0; y < size.height; y++) {
    for (let x = 0; x < size.width; x++) {
      const point = project(h, x + 0.5, y + 0.5)
      const sx = Math.min(width - 1.001, Math.max(0, point.x - 0.5))
      const sy = Math.min(height - 1.001, Math.max(0, point.y - 0.5))
      const x0 = Math.floor(sx)
      const y0 = Math.floor(sy)
      const fx = sx - x0
      const fy = sy - y0
      const i00 = (y0 * width + x0) * 4
      const i01 = i00 + 4
      const i10 = i00 + width * 4
      const i11 = i10 + 4
      const o = (y * size.width + x) * 4
      for (let channel = 0; channel < 4; channel++) {
        out[o + channel] =
          ((data[i00 + channel] ?? 0) * (1 - fx) + (data[i01 + channel] ?? 0) * fx) * (1 - fy) +
          ((data[i10 + channel] ?? 0) * (1 - fx) + (data[i11 + channel] ?? 0) * fx) * fy
      }
    }
  }
  return { data: out, width: size.width, height: size.height }
}

function luminanceAt(data: Uint8ClampedArray, offset: number): number {
  return (
    0.299 * (data[offset] ?? 0) + 0.587 * (data[offset + 1] ?? 0) + 0.114 * (data[offset + 2] ?? 0)
  )
}

/** Otsu's threshold of a list of grey levels (0 to 255). */
export function otsuThreshold(levels: ArrayLike<number>): number {
  const histogram = new Array<number>(256).fill(0)
  for (let index = 0; index < levels.length; index++) {
    const level = Math.min(255, Math.max(0, Math.round(levels[index] ?? 0)))
    histogram[level] = (histogram[level] ?? 0) + 1
  }
  const total = levels.length
  let sum = 0
  for (let level = 0; level < 256; level++) sum += level * (histogram[level] ?? 0)
  let sumBelow = 0
  let countBelow = 0
  let best = 0
  let threshold = 128
  for (let level = 0; level < 256; level++) {
    countBelow += histogram[level] ?? 0
    if (countBelow === 0) continue
    const countAbove = total - countBelow
    if (countAbove === 0) break
    sumBelow += level * (histogram[level] ?? 0)
    const meanBelow = sumBelow / countBelow
    const meanAbove = (sum - sumBelow) / countAbove
    const between = countBelow * countAbove * (meanBelow - meanAbove) ** 2
    if (between > best) {
      best = between
      threshold = level
    }
  }
  return threshold
}

/**
 * Finds a sheet of paper in a photo: the largest bright area (paper is lighter than the table
 * under it) and its four extreme corners. Expects a small image (a few hundred pixels wide).
 * Returns null when no clear sheet stands out, for instance on a scan with no background.
 */
export function detectSheet(pixels: Pixels): Quad | null {
  const { data, width, height } = pixels
  const levels = new Float32Array(width * height)
  for (let index = 0; index < levels.length; index++) levels[index] = luminanceAt(data, index * 4)
  const threshold = otsuThreshold(levels)
  const bright = new Uint8Array(levels.length)
  for (let index = 0; index < levels.length; index++) {
    bright[index] = (levels[index] ?? 0) > threshold ? 1 : 0
  }

  // Largest bright area (4-connected), found with a stack-based flood fill.
  const label = new Int32Array(levels.length)
  let bestLabel = 0
  let bestSize = 0
  let next = 1
  const stack: number[] = []
  for (let start = 0; start < levels.length; start++) {
    if (!bright[start] || label[start]) continue
    let size = 0
    label[start] = next
    stack.push(start)
    while (stack.length > 0) {
      const index = stack.pop() ?? 0
      size++
      const x = index % width
      const neighbours = [
        x > 0 ? index - 1 : -1,
        x < width - 1 ? index + 1 : -1,
        index - width,
        index + width,
      ]
      for (const neighbour of neighbours) {
        if (neighbour >= 0 && neighbour < levels.length && bright[neighbour] && !label[neighbour]) {
          label[neighbour] = next
          stack.push(neighbour)
        }
      }
    }
    if (size > bestSize) {
      bestSize = size
      bestLabel = next
    }
    next++
  }
  const share = bestSize / levels.length
  if (share < 0.15 || share > 0.97) return null

  // Corners: the points of the area furthest along each diagonal.
  const best = { tl: Infinity, tr: -Infinity, br: -Infinity, bl: Infinity }
  const corners = {
    tl: { x: 0, y: 0 },
    tr: { x: 0, y: 0 },
    br: { x: 0, y: 0 },
    bl: { x: 0, y: 0 },
  }
  let touchesAllSides = 0
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (label[y * width + x] !== bestLabel) continue
      if (x + y < best.tl) [best.tl, corners.tl] = [x + y, { x, y }]
      if (x - y > best.tr) [best.tr, corners.tr] = [x - y, { x, y }]
      if (x + y > best.br) [best.br, corners.br] = [x + y, { x, y }]
      if (x - y < best.bl) [best.bl, corners.bl] = [x - y, { x, y }]
      if (x === 0 || y === 0 || x === width - 1 || y === height - 1) touchesAllSides++
    }
  }
  // A sheet that fills the whole photo has no background to find.
  if (touchesAllSides > 2 * (width + height) * 0.6) return null
  const toFraction = (point: Point): Point => ({
    x: Math.min(1, Math.max(0, (point.x + 0.5) / width)),
    y: Math.min(1, Math.max(0, (point.y + 0.5) / height)),
  })
  return [
    toFraction(corners.tl),
    toFraction(corners.tr),
    toFraction(corners.br),
    toFraction(corners.bl),
  ]
}

/**
 * Estimates the slant of the text lines, in degrees (positive: lines go down to the right),
 * by trying small angles and keeping the one whose dark-pixel rows are the sharpest
 * (projection profile). Expects a small image. Returns 0 when nothing stands out.
 */
export function estimateSkew(pixels: Pixels, maxAngle = 10, step = 0.25): number {
  const { data, width, height } = pixels
  const levels = new Float32Array(width * height)
  for (let index = 0; index < levels.length; index++) levels[index] = luminanceAt(data, index * 4)
  const threshold = otsuThreshold(levels)
  const ink: number[] = []
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if ((levels[y * width + x] ?? 255) <= threshold) ink.push(x, y)
    }
  }
  const count = ink.length / 2
  if (count < 50 || count > width * height * 0.5) return 0

  const score = (degrees: number) => {
    const slope = Math.tan((degrees * Math.PI) / 180)
    const margin = Math.ceil(Math.abs(slope) * width) + 1
    const rows = new Float32Array(height + margin * 2)
    for (let index = 0; index < ink.length; index += 2) {
      const row = Math.round((ink[index + 1] ?? 0) - (ink[index] ?? 0) * slope) + margin
      rows[row] = (rows[row] ?? 0) + 1
    }
    let total = 0
    for (let row = 1; row < rows.length; row++) {
      total += ((rows[row] ?? 0) - (rows[row - 1] ?? 0)) ** 2
    }
    return total
  }

  const flat = score(0)
  let bestAngle = 0
  let bestScore = flat
  for (let angle = -maxAngle; angle <= maxAngle + 1e-9; angle += step) {
    const value = score(angle)
    if (value > bestScore) {
      bestScore = value
      bestAngle = angle
    }
  }
  // Ignore a gain too small to be a real slant.
  return bestScore > flat * 1.15 ? Math.round(bestAngle * 100) / 100 : 0
}
