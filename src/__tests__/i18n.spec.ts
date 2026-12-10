import { describe, expect, it } from 'vitest'
import en from '@/locales/en.json'
import fr from '@/locales/fr.json'
import { detectLocale, isLocale } from '@/i18n'

function keysOf(value: unknown, prefix = ''): string[] {
  if (typeof value !== 'object' || value === null) return [prefix]
  return Object.entries(value).flatMap(([key, child]) =>
    keysOf(child, prefix ? `${prefix}.${key}` : key),
  )
}

describe('detectLocale', () => {
  it('prefers the saved locale', () => {
    expect(detectLocale('fr', ['en-US'])).toBe('fr')
  })

  it('falls back to the first supported browser language', () => {
    expect(detectLocale(null, ['de-DE', 'fr-CA', 'en'])).toBe('fr')
  })

  it('ignores an unsupported saved value', () => {
    expect(detectLocale('xx', ['en-GB'])).toBe('en')
  })

  it('defaults to English', () => {
    expect(detectLocale(null, ['de-DE'])).toBe('en')
  })
})

describe('isLocale', () => {
  it('accepts only supported codes', () => {
    expect(isLocale('en')).toBe(true)
    expect(isLocale('es')).toBe(false)
    expect(isLocale(null)).toBe(false)
  })
})

describe('translations', () => {
  it('have the same keys in English and French', () => {
    expect(keysOf(fr).sort()).toEqual(keysOf(en).sort())
  })
})
