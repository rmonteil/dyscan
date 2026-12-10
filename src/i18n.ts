import { createI18n } from 'vue-i18n'
import en from './locales/en.json'
import fr from './locales/fr.json'

export const SUPPORTED_LOCALES = ['en', 'fr'] as const
export type Locale = (typeof SUPPORTED_LOCALES)[number]

const STORAGE_KEY = 'dyscan.locale'

function isLocale(value: string | null | undefined): value is Locale {
  return value !== null && value !== undefined && (SUPPORTED_LOCALES as readonly string[]).includes(value)
}

/** Picks the saved locale, then the browser language, then English. */
export function detectLocale(): Locale {
  const saved = localStorage.getItem(STORAGE_KEY)
  if (isLocale(saved)) return saved
  const browser = navigator.language.slice(0, 2).toLowerCase()
  return isLocale(browser) ? browser : 'en'
}

export function saveLocale(locale: Locale): void {
  localStorage.setItem(STORAGE_KEY, locale)
  document.documentElement.lang = locale
}

type MessageSchema = typeof en

export const initialLocale: Locale = detectLocale()

export const i18n = createI18n<[MessageSchema], Locale>({
  legacy: false,
  locale: initialLocale,
  fallbackLocale: 'en',
  messages: { en, fr },
})
