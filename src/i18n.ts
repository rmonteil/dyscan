import { createI18n } from 'vue-i18n'
import en from './locales/en.json'
import fr from './locales/fr.json'

export const SUPPORTED_LOCALES = ['en', 'fr'] as const
export type Locale = (typeof SUPPORTED_LOCALES)[number]

/** Each language is shown in its own name, whatever the current UI language. */
export const LOCALE_NAMES: Record<Locale, string> = { en: 'English', fr: 'Français' }

const STORAGE_KEY = 'dyscan.locale'

export function isLocale(value: string | null | undefined): value is Locale {
  return typeof value === 'string' && (SUPPORTED_LOCALES as readonly string[]).includes(value)
}

/** Picks the saved locale, then the first supported browser language, then English. */
export function detectLocale(
  saved: string | null = localStorage.getItem(STORAGE_KEY),
  browserLanguages: readonly string[] = navigator.languages,
): Locale {
  if (isLocale(saved)) return saved
  for (const language of browserLanguages) {
    const code = language.slice(0, 2).toLowerCase()
    if (isLocale(code)) return code
  }
  return 'en'
}

export function saveLocale(locale: Locale): void {
  localStorage.setItem(STORAGE_KEY, locale)
  document.documentElement.lang = locale
}

type MessageSchema = typeof en

export const initialLocale: Locale = detectLocale()

export const i18n = createI18n<[MessageSchema], Locale, false>({
  // Composition API mode; the option is deprecated but still defaults to legacy mode in v11.
  // eslint-disable-next-line @typescript-eslint/no-deprecated
  legacy: false,
  locale: initialLocale,
  fallbackLocale: 'en',
  messages: { en, fr },
})
