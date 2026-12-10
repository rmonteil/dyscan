import { luminance, type Pixels } from '@/render/pixels'

/** Luminance of the paper: most of a page is paper, so it is the median luminance. */
export function paperLevel(pixels: Pixels): number {
  const { data, width, height } = pixels
  const histogram = new Uint32Array(256)
  const step = Math.max(1, Math.floor((width * height) / 200_000))
  let count = 0
  for (let index = 0; index < width * height; index += step) {
    const level = Math.round(luminance(data, index * 4))
    histogram[level] = (histogram[level] ?? 0) + 1
    count += 1
  }
  let seen = 0
  for (let level = 0; level < 256; level++) {
    seen += histogram[level] ?? 0
    if (seen * 2 >= count) return level
  }
  return 255
}

/** Darker than this share of the paper's luminance is ink. */
const INK_SHARE = 0.75
/** Lighter than this share of the paper's luminance is paper, or text showing through it. */
const PAPER_SHARE = 0.9

function inkOf(pixels: Pixels, paper: number): Uint8Array {
  const { data, width, height } = pixels
  const ink = new Uint8Array(width * height)
  const level = paper * INK_SHARE
  for (let index = 0; index < ink.length; index++) {
    ink[index] = luminance(data, index * 4) < level ? 1 : 0
  }
  return ink
}

/**
 * Turns paper and very faint marks white: text printed on the back of a thin sheet shows
 * through it, a little darker than the paper, and Tesseract reads it as text.
 */
export function whitenPaper(pixels: Pixels, paper = paperLevel(pixels)): void {
  const { data } = pixels
  const level = paper * PAPER_SHARE
  for (let offset = 0; offset < data.length; offset += 4) {
    if (luminance(data, offset) < level) continue
    data[offset] = 255
    data[offset + 1] = 255
    data[offset + 2] = 255
  }
}

/**
 * Marks the ink of straight runs at least `minLength` long, along rows (`horizontal`) or
 * columns. A run may wander one pixel aside, so lines drawn slightly crooked on a photo are
 * still found.
 */
function markRuns(
  ink: Uint8Array,
  width: number,
  height: number,
  horizontal: boolean,
  minLength: number,
): Uint8Array {
  const marked = new Uint8Array(ink.length)
  const lines = horizontal ? height : width
  const length = horizontal ? width : height
  const at = (line: number, position: number) =>
    horizontal ? line * width + position : position * width + line
  const near = (line: number, position: number) => {
    for (let side = Math.max(0, line - 1); side <= Math.min(lines - 1, line + 1); side++) {
      if (ink[at(side, position)] === 1) return true
    }
    return false
  }
  for (let line = 0; line < lines; line++) {
    let start = -1
    for (let position = 0; position <= length; position++) {
      const inRun = position < length && near(line, position)
      if (inRun) {
        if (start === -1) start = position
        continue
      }
      if (start !== -1 && position - start >= minLength) {
        for (let along = start; along < position; along++) {
          const index = at(line, along)
          if (ink[index] === 1) marked[index] = 1
        }
      }
      start = -1
    }
  }
  return marked
}

/**
 * Whether a vertical stroke touches a horizontal line at its top or bottom end, as the sides
 * of a table cell or a box do (letters inside the cell stay clear of its borders).
 */
function touchesLine(
  across: Uint8Array,
  width: number,
  height: number,
  x: number,
  y: number,
): boolean {
  const reach = 4
  for (let dy = -reach; dy <= reach; dy++) {
    const row = y + dy
    if (row < 0 || row >= height) continue
    for (let dx = -2; dx <= 2; dx++) {
      const column = x + dx
      if (column >= 0 && column < width && across[row * width + column] === 1) return true
    }
  }
  return false
}

/**
 * Erases the rulings of a page before it is read: table borders, boxes around titles, lines to
 * write on. Tesseract reads the sides of table cells as "|" or "I", sizes lines by the height
 * of the cell, and merges the rows of a table with the text around it. Letters are kept: a
 * horizontal ruling is far longer than any letter stroke, and a vertical one either is very
 * long or runs from one horizontal ruling to another.
 */
export function eraseRulings(pixels: Pixels, paper = paperLevel(pixels)): void {
  const { data, width, height } = pixels
  if (width < 8 || height < 8) return
  const ink = inkOf(pixels, paper)
  const horizontal = markRuns(ink, width, height, true, Math.max(40, Math.round(width * 0.05)))

  // Vertical strokes that could be a cell side, kept only when they meet horizontal rulings at
  // both ends (a letter may touch a border with its tail, never with both ends), or when they
  // are long enough to be a margin rule on their own.
  const shortest = Math.max(16, Math.round(height * 0.008))
  const longest = Math.max(40, Math.round(height * 0.06))
  const vertical = new Uint8Array(ink.length)
  for (let x = 0; x < width; x++) {
    let start = -1
    for (let y = 0; y <= height; y++) {
      const inRun =
        y < height &&
        (ink[y * width + x] === 1 ||
          (x > 0 && ink[y * width + x - 1] === 1) ||
          (x < width - 1 && ink[y * width + x + 1] === 1))
      if (inRun) {
        if (start === -1) start = y
        continue
      }
      const runLength = y - start
      if (
        start !== -1 &&
        runLength >= shortest &&
        (runLength >= longest ||
          (touchesLine(horizontal, width, height, x, start) &&
            touchesLine(horizontal, width, height, x, y - 1)))
      ) {
        for (let row = start; row < y; row++) {
          const index = row * width + x
          if (ink[index] === 1) vertical[index] = 1
        }
      }
      start = -1
    }
  }

  // Erase, with two pixels around for the soft edges of a photographed line.
  const edge = 2
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let hit = false
      for (let dy = -edge; dy <= edge && !hit; dy++) {
        for (let dx = -edge; dx <= edge && !hit; dx++) {
          const row = y + dy
          const column = x + dx
          if (row < 0 || row >= height || column < 0 || column >= width) continue
          const index = row * width + column
          hit = horizontal[index] === 1 || vertical[index] === 1
        }
      }
      if (!hit) continue
      const offset = (y * width + x) * 4
      data[offset] = 255
      data[offset + 1] = 255
      data[offset + 2] = 255
    }
  }
}

/**
 * Narrows a word's box to the rows that hold its letters. Tesseract's boxes sometimes reach up
 * or down to a bit of a table border or a speck, which makes the word look twice its size: the
 * letters are the band of inked rows with the most ink, with the marks just above or below it
 * (accents, the dots of "i" and "j").
 */
export function inkRows(
  pixels: Pixels,
  box: { x0: number; y0: number; x1: number; y1: number },
  paper: number,
): { y0: number; y1: number } {
  const { data, width, height } = pixels
  const x0 = Math.max(0, Math.floor(box.x0))
  const x1 = Math.min(width, Math.ceil(box.x1))
  const y0 = Math.max(0, Math.floor(box.y0))
  const y1 = Math.min(height, Math.ceil(box.y1))
  if (x1 <= x0 || y1 <= y0) return { y0: box.y0, y1: box.y1 }
  const level = paper * INK_SHARE
  const counts: number[] = []
  const lefts: number[] = []
  const rights: number[] = []
  for (let y = y0; y < y1; y++) {
    let count = 0
    let left = x1
    let right = x0
    for (let x = x0; x < x1; x++) {
      if (luminance(data, (y * width + x) * 4) >= level) continue
      count++
      left = Math.min(left, x)
      right = Math.max(right, x + 1)
    }
    counts.push(count)
    lefts.push(left)
    rights.push(right)
  }
  // Bands of inked rows; the letters are the band with the most ink.
  const bands: { start: number; end: number; ink: number; left: number; right: number }[] = []
  counts.forEach((count, index) => {
    if (count === 0) return
    const last = bands.at(-1)
    const left = lefts[index] ?? x0
    const right = rights[index] ?? x1
    if (last && index - last.end <= 2) {
      last.end = index + 1
      last.ink += count
      last.left = Math.min(last.left, left)
      last.right = Math.max(last.right, right)
    } else {
      bands.push({ start: index, end: index + 1, ink: count, left, right })
    }
  })
  const main = bands.reduce<(typeof bands)[number] | undefined>(
    (best, band) => (best && best.ink >= band.ink ? best : band),
    undefined,
  )
  if (!main) return { y0: box.y0, y1: box.y1 }
  let start = main.start
  let end = main.end
  // Accents and dots sit a few pixels from their letter, and are much smaller than it; a
  // border or a speck is further, or larger, and a ruling runs across the whole word. Only
  // the nearest band on each side may join.
  const mainHeight = main.end - main.start
  const reach = Math.max(3, mainHeight * 0.35)
  const wordWidth = x1 - x0
  const joins = (band: (typeof bands)[number], gap: number) =>
    gap <= reach &&
    band.end - band.start <= Math.max(3, mainHeight * 0.45) &&
    !(wordWidth > mainHeight * 2 && band.right - band.left > wordWidth * 0.6)
  const above = bands.filter((band) => band.end <= start).at(-1)
  if (above && joins(above, start - above.end)) start = above.start
  const below = bands.find((band) => band.start >= end)
  if (below && joins(below, below.start - end)) end = below.end
  return { y0: y0 + start, y1: y0 + end }
}
