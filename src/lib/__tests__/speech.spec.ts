import { describe, expect, it } from 'vitest'
import { pickVoice, wordLength } from '@/lib/speech'

const voice = (lang: string, localService: boolean) =>
  ({ lang, localService, name: lang }) as SpeechSynthesisVoice

describe('pickVoice', () => {
  it('prefers a voice installed on the device, in the right language', () => {
    const voices = [voice('en-US', true), voice('fr-FR', false), voice('fr-CA', true)]
    expect(pickVoice(voices, 'fr')?.lang).toBe('fr-CA')
    expect(pickVoice(voices, 'de')).toBeNull()
  })
})

describe('wordLength', () => {
  it('measures the word at a position, apostrophes included', () => {
    expect(wordLength('Le cycle de l’eau', 12)).toBe(5)
    expect(wordLength('Le cycle', 3)).toBe(5)
  })
})
