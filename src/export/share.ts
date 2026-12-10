export type ShareOutcome = 'shared' | 'downloaded' | 'cancelled'

/** Whether this browser can share files with other apps. */
export function canShareFiles(file?: File): boolean {
  if (typeof navigator.canShare !== 'function') return false
  const probe = file ?? new File([''], 'probe.pdf', { type: 'application/pdf' })
  return navigator.canShare({ files: [probe] })
}

/** Saves a file to the device. */
export function download(file: File): void {
  const url = URL.createObjectURL(file)
  const link = document.createElement('a')
  link.href = url
  link.download = file.name
  link.click()
  setTimeout(() => {
    URL.revokeObjectURL(url)
  }, 60_000)
}

/** Opens the share sheet with the file, or downloads it where files cannot be shared. */
export async function shareOrDownload(file: File, title: string): Promise<ShareOutcome> {
  if (!canShareFiles(file)) {
    download(file)
    return 'downloaded'
  }
  try {
    await navigator.share({ files: [file], title })
    return 'shared'
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') return 'cancelled'
    throw error
  }
}
