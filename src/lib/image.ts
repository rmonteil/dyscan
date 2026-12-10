import { detectSheet, estimateSkew, flattenedSize, warpQuad, type Quad } from './geometry'

/** Longest side, in pixels, of a stored page: about an A4 page at 300 dpi. */
export const MAX_PAGE_SIDE = 3508

export type QuarterTurn = 0 | 90 | 180 | 270

export interface Size {
  width: number
  height: number
}

export interface EncodedImage extends Size {
  blob: Blob
}

/** Scales a size down (never up) so that its longest side fits in `maxSide`. */
export function fitWithin(size: Size, maxSide: number): Size {
  const longest = Math.max(size.width, size.height)
  if (longest <= maxSide) return { width: size.width, height: size.height }
  const scale = maxSide / longest
  return {
    width: Math.max(1, Math.round(size.width * scale)),
    height: Math.max(1, Math.round(size.height * scale)),
  }
}

/** Size of an image after turning it by a multiple of 90 degrees. */
export function rotatedSize(size: Size, turn: QuarterTurn): Size {
  return turn === 90 || turn === 270 ? { width: size.height, height: size.width } : size
}

export function isSupportedImage(file: Blob): boolean {
  return file.type.startsWith('image/')
}

export function isPdf(file: Blob): boolean {
  return file.type === 'application/pdf'
}

function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob)
        else reject(new Error('Could not encode the image'))
      },
      type,
      quality,
    )
  })
}

/** Encodes a canvas as WebP, or JPEG on browsers that cannot encode WebP. */
export async function encodeCanvas(canvas: HTMLCanvasElement): Promise<EncodedImage> {
  let blob = await canvasToBlob(canvas, 'image/webp', 0.9)
  if (blob.type !== 'image/webp') blob = await canvasToBlob(canvas, 'image/jpeg', 0.9)
  return { blob, width: canvas.width, height: canvas.height }
}

function createCanvas(size: Size): {
  canvas: HTMLCanvasElement
  context: CanvasRenderingContext2D
} {
  const canvas = document.createElement('canvas')
  canvas.width = size.width
  canvas.height = size.height
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Canvas 2D is not available')
  return { canvas, context }
}

/**
 * Decodes an image (applying its EXIF orientation), turns it, scales it down to
 * {@link MAX_PAGE_SIDE} and re-encodes it.
 */
export async function normalizeImage(source: Blob, turn: QuarterTurn = 0): Promise<EncodedImage> {
  const bitmap = await createImageBitmap(source, { imageOrientation: 'from-image' })
  try {
    const scaled = fitWithin(bitmap, MAX_PAGE_SIDE)
    const { canvas, context } = createCanvas(rotatedSize(scaled, turn))
    context.translate(canvas.width / 2, canvas.height / 2)
    context.rotate((turn * Math.PI) / 180)
    context.drawImage(bitmap, -scaled.width / 2, -scaled.height / 2, scaled.width, scaled.height)
    return await encodeCanvas(canvas)
  } finally {
    bitmap.close()
  }
}

/** Part of an image to keep, as fractions (0 to 1) of its width and height. */
export interface CropRect {
  x: number
  y: number
  width: number
  height: number
}

export const FULL_CROP: CropRect = { x: 0, y: 0, width: 1, height: 1 }

/** Smallest side of a crop, as a fraction of the image. */
export const MIN_CROP = 0.05

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max)

/** Keeps a crop inside the image and no smaller than {@link MIN_CROP}. */
export function clampCrop(rect: CropRect): CropRect {
  const width = clamp(rect.width, MIN_CROP, 1)
  const height = clamp(rect.height, MIN_CROP, 1)
  return {
    x: clamp(rect.x, 0, 1 - width),
    y: clamp(rect.y, 0, 1 - height),
    width,
    height,
  }
}

/** The pixels of an image that a crop keeps. */
export function cropPixels(size: Size, rect: CropRect): Size & { x: number; y: number } {
  const x = Math.round(rect.x * size.width)
  const y = Math.round(rect.y * size.height)
  return {
    x,
    y,
    width: Math.max(1, Math.min(Math.round(rect.width * size.width), size.width - x)),
    height: Math.max(1, Math.min(Math.round(rect.height * size.height), size.height - y)),
  }
}

/** Keeps only part of an image. */
export async function cropImage(source: Blob, rect: CropRect): Promise<EncodedImage> {
  const bitmap = await createImageBitmap(source)
  try {
    const area = cropPixels(bitmap, rect)
    const { canvas, context } = createCanvas(area)
    context.drawImage(
      bitmap,
      area.x,
      area.y,
      area.width,
      area.height,
      0,
      0,
      area.width,
      area.height,
    )
    return await encodeCanvas(canvas)
  } finally {
    bitmap.close()
  }
}

/** Decodes an image into a canvas no larger than `maxSide`, for quick analysis. */
async function smallPixels(source: Blob, maxSide: number): Promise<ImageData> {
  const bitmap = await createImageBitmap(source)
  try {
    const size = fitWithin(bitmap, maxSide)
    const { canvas, context } = createCanvas(size)
    context.drawImage(bitmap, 0, 0, size.width, size.height)
    return context.getImageData(0, 0, canvas.width, canvas.height)
  } finally {
    bitmap.close()
  }
}

/** Corners of the sheet of paper in a photo, or null when no sheet stands out. */
export async function findSheet(source: Blob): Promise<Quad | null> {
  return detectSheet(await smallPixels(source, 400))
}

/** Flattens the sheet whose corners are `quad` into an upright rectangle (perspective fix). */
export async function warpImage(source: Blob, quad: Quad): Promise<EncodedImage> {
  const bitmap = await createImageBitmap(source)
  let pixels: ImageData
  try {
    const { canvas, context } = createCanvas(bitmap)
    context.drawImage(bitmap, 0, 0)
    pixels = context.getImageData(0, 0, canvas.width, canvas.height)
  } finally {
    bitmap.close()
  }
  const size = flattenedSize(quad, pixels, MAX_PAGE_SIDE)
  const warped = warpQuad(pixels, quad, size)
  if (!warped) throw new Error('These corners do not make a sheet')
  const { canvas, context } = createCanvas(size)
  const output = context.createImageData(warped.width, warped.height)
  output.data.set(warped.data)
  context.putImageData(output, 0, 0)
  return encodeCanvas(canvas)
}

/** Smallest slant worth fixing, in degrees: below this, lines read as straight. */
const MIN_SKEW = 0.5

/**
 * Turns a page whose text lines slant slightly (a photo taken a little crooked) so the lines
 * are level. Returns null when the page is already straight.
 */
export async function deskewImage(source: Blob): Promise<EncodedImage | null> {
  const angle = estimateSkew(await smallPixels(source, 800))
  if (Math.abs(angle) < MIN_SKEW) return null
  const bitmap = await createImageBitmap(source)
  try {
    const { canvas, context } = createCanvas(bitmap)
    // The corners uncovered by the turn take the colour of the paper's corner.
    context.drawImage(bitmap, 0, 0)
    const corner = context.getImageData(2, 2, 1, 1).data
    context.fillStyle = `rgb(${String(corner[0] ?? 255)} ${String(corner[1] ?? 255)} ${String(corner[2] ?? 255)})`
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.translate(canvas.width / 2, canvas.height / 2)
    context.rotate((-angle * Math.PI) / 180)
    context.drawImage(bitmap, -canvas.width / 2, -canvas.height / 2)
    return await encodeCanvas(canvas)
  } finally {
    bitmap.close()
  }
}
