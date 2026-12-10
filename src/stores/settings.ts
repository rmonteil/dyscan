import { defineStore } from 'pinia'
import { ref, watch } from 'vue'
import { DEFAULT_SETTINGS, parseSettings, type ReadingSettings } from '@/render/settings'

const STORAGE_KEY = 'dyscan.readingSettings'

function load(): ReadingSettings {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    return parseSettings(saved ? JSON.parse(saved) : null)
  } catch {
    return { ...DEFAULT_SETTINGS }
  }
}

export const useSettingsStore = defineStore('settings', () => {
  const settings = ref<ReadingSettings>(load())

  watch(
    settings,
    (value) => {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(value))
    },
    { deep: true },
  )

  function reset(): void {
    settings.value = { ...DEFAULT_SETTINGS }
  }

  return { settings, reset }
})
