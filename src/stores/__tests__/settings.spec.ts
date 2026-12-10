import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it } from 'vitest'
import { nextTick } from 'vue'
import { BUILT_IN_PRESETS } from '@/render/presets'
import { useSettingsStore } from '@/stores/settings'

describe('settings store', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
  })

  it('applies a preset without touching the page growth choice', () => {
    const store = useSettingsStore()
    store.settings.keepTextSize = false
    store.apply(BUILT_IN_PRESETS.spaced)
    expect(store.settings).toMatchObject({ font: 'atkinson', keepTextSize: false })
  })

  it('saves, replaces and deletes personal presets, and remembers them', async () => {
    const store = useSettingsStore()
    store.settings.font = 'lexend'
    store.savePreset('Homework')
    store.settings.font = 'system'
    store.savePreset(' homework ')
    expect(store.presets).toHaveLength(1)
    expect(store.presets[0]?.settings.font).toBe('system')
    await nextTick()

    setActivePinia(createPinia())
    const reloaded = useSettingsStore()
    expect(reloaded.presets.map((preset) => preset.name)).toEqual(['Homework'])
    expect(reloaded.settings.font).toBe('system')

    reloaded.deletePreset(reloaded.presets[0]?.id ?? '')
    expect(reloaded.presets).toEqual([])
  })
})
