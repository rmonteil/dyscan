/**
 * Reading aloud with the browser's own speech synthesis (free, no service called by the app;
 * voices installed on the device are preferred). The word being read is highlighted with the
 * CSS Custom Highlight API where the browser has it.
 */

export function canSpeak(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window
}

const HIGHLIGHT = 'dyscan-spoken-word'

/** Where a character of an element's text is, across its text nodes. */
function rangeAt(element: Element, start: number, length: number): Range | null {
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT)
  let offset = 0
  const range = document.createRange()
  let started = false
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const size = node.textContent?.length ?? 0
    if (!started && start < offset + size) {
      range.setStart(node, start - offset)
      started = true
    }
    if (started && start + length <= offset + size) {
      range.setEnd(node, start + length - offset)
      return range
    }
    offset += size
  }
  return null
}

function highlight(range: Range | null): void {
  if (!('highlights' in CSS)) return
  if (range) CSS.highlights.set(HIGHLIGHT, new Highlight(range))
  else CSS.highlights.delete(HIGHLIGHT)
}

/** The voice for a language: one installed on the device first. */
export function pickVoice(
  voices: readonly SpeechSynthesisVoice[],
  language: string,
): SpeechSynthesisVoice | null {
  const prefix = language.toLowerCase().slice(0, 2)
  const matching = voices.filter((voice) => voice.lang.toLowerCase().startsWith(prefix))
  return matching.find((voice) => voice.localService) ?? matching[0] ?? null
}

/** Length of the word starting at `index`, for browsers that do not give it. */
export function wordLength(text: string, index: number): number {
  const match = /^[\p{L}\p{N}'’-]+/u.exec(text.slice(index))
  return match ? match[0].length : 1
}

export interface ReadAloud {
  stop: () => void
}

/**
 * Reads the text of the elements one after the other, highlighting each word and keeping
 * the element being read in view. `onEnd` is called when reading ends or is stopped.
 */
export function readAloud(
  elements: readonly Element[],
  options: { language: string; rate: number; onEnd: () => void },
): ReadAloud {
  const synth = window.speechSynthesis
  synth.cancel()
  let stopped = false
  const voice = pickVoice(synth.getVoices(), options.language)
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches

  const finish = () => {
    highlight(null)
    options.onEnd()
  }

  const speak = (index: number) => {
    const element = elements[index]
    if (stopped) return
    if (!element) {
      finish()
      return
    }
    const text = element.textContent
    if (!text.trim()) {
      speak(index + 1)
      return
    }
    element.scrollIntoView({ block: 'center', behavior: reduceMotion ? 'auto' : 'smooth' })
    const utterance = new SpeechSynthesisUtterance(text)
    utterance.lang = voice?.lang ?? options.language
    if (voice) utterance.voice = voice
    utterance.rate = options.rate
    utterance.onboundary = (event) => {
      if (event.name !== 'word') return
      const length = event.charLength || wordLength(text, event.charIndex)
      highlight(rangeAt(element, event.charIndex, length))
    }
    utterance.onend = () => {
      speak(index + 1)
    }
    utterance.onerror = () => {
      if (!stopped) finish()
    }
    synth.speak(utterance)
  }

  speak(0)
  return {
    stop: () => {
      stopped = true
      synth.cancel()
      finish()
    },
  }
}
