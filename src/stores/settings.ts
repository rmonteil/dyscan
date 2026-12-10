import { defineStore } from 'pinia'
import { ref, watch } from 'vue'
import { parsePresets, presetOf, type PersonalPreset, type PresetSettings } from '@/render/presets'
import { DEFAULT_SETTINGS, parseSettings, type ReadingSettings } from '@/render/settings'

const STORAGE_KEY = 'dyscan.readingSettings'
const PRESETS_KEY = 'dyscan.readingPresets'

function read<T>(key: string, parse: (raw: unknown) => T): T {
  try {
    const saved = localStorage.getItem(key)
    return parse(saved ? JSON.parse(saved) : null)
  } catch {
    return parse(null)
  }
}

/**
 * Reading settings, kept on this device and used for every document, and the presets the
 * reader saved under a name.
 */
export const useSettingsStore = defineStore('settings', () => {
  const settings = ref<ReadingSettings>(read(STORAGE_KEY, parseSettings))
  const presets = ref<PersonalPreset[]>(read(PRESETS_KEY, parsePresets))

  watch(
    settings,
    (value) => {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(value))
    },
    {
      deep: true,
    },
  )
  watch(
    presets,
    (value) => {
      localStorage.setItem(PRESETS_KEY, JSON.stringify(value))
    },
    {
      deep: true,
    },
  )

  function reset(): void {
    settings.value = { ...DEFAULT_SETTINGS, keepTextSize: settings.value.keepTextSize }
  }

  function apply(preset: PresetSettings): void {
    settings.value = { ...settings.value, ...preset }
  }

  /** Saves the current settings under a name, replacing a preset of the same name. */
  function savePreset(name: string): void {
    const trimmed = name.trim()
    if (!trimmed) return
    const existing = presets.value.find(
      (preset) => preset.name.toLocaleLowerCase() === trimmed.toLocaleLowerCase(),
    )
    const saved = presetOf(settings.value)
    if (existing) {
      existing.settings = saved
    } else {
      presets.value.push({ id: crypto.randomUUID(), name: trimmed, settings: saved })
    }
  }

  function deletePreset(id: string): void {
    presets.value = presets.value.filter((preset) => preset.id !== id)
  }

  return { settings, presets, reset, apply, savePreset, deletePreset }
})
