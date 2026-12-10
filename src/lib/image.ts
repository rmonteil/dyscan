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
