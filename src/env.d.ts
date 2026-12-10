/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL?: string
  readonly VITE_SUPABASE_ANON_KEY?: string
  /** Set to "local" to load OCR files from this site instead of jsDelivr. */
  readonly VITE_OCR_ASSETS?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
