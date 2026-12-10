<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { FONT_FAMILIES, FONT_LABELS, READING_FONTS, READING_THEMES } from '@/render/settings'
import { useSettingsStore } from '@/stores/settings'

const { t } = useI18n()
const store = useSettingsStore()
</script>

<template>
  <section class="settings-panel" :aria-label="t('settings.title')">
    <fieldset>
      <legend>{{ t('settings.font') }}</legend>
      <label v-for="font in READING_FONTS" :key="font" class="choice">
        <input v-model="store.settings.font" type="radio" name="font" :value="font" />
        <span :style="{ fontFamily: FONT_FAMILIES[font] }">{{ FONT_LABELS[font] }}</span>
      </label>
    </fieldset>

    <label class="range">
      <span>{{ t('settings.letterSpacing') }}</span>
      <input
        v-model.number="store.settings.letterSpacing"
        type="range"
        min="0"
        max="0.3"
        step="0.025"
      />
    </label>
    <label class="range">
      <span>{{ t('settings.wordSpacing') }}</span>
      <input v-model.number="store.settings.wordSpacing" type="range" min="0" max="1" step="0.05" />
    </label>
    <label class="range">
      <span>{{ t('settings.lineSpacing') }}</span>
      <input
        v-model.number="store.settings.lineSpacing"
        type="range"
        min="1"
        max="2.5"
        step="0.1"
      />
    </label>
    <label class="choice">
      <input v-model="store.settings.plainBackground" type="checkbox" />
      <span>{{ t('settings.plainBackground') }}</span>
    </label>

    <h3>{{ t('settings.readingView') }}</h3>
    <label class="range">
      <span>{{ t('settings.readingSize') }}</span>
      <input
        v-model.number="store.settings.readingSize"
        type="range"
        min="0.875"
        max="2.5"
        step="0.125"
      />
    </label>
    <fieldset>
      <legend>{{ t('settings.theme') }}</legend>
      <label v-for="theme in READING_THEMES" :key="theme" class="choice">
        <input v-model="store.settings.theme" type="radio" name="theme" :value="theme" />
        <span>{{ t(`settings.themes.${theme}`) }}</span>
      </label>
    </fieldset>

    <button type="button" class="button link" @click="store.reset()">
      {{ t('settings.reset') }}
    </button>
  </section>
</template>

<style scoped>
.settings-panel {
  display: grid;
  gap: 0.75rem;
  padding: 1.25rem;
  border-radius: var(--radius);
  background: var(--color-surface);
  box-shadow: var(--shadow-soft);
}

input[type='range'] {
  width: 100%;
}

fieldset {
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem 1rem;
  margin: 0;
  padding: 0;
  border: 0;
}

legend {
  margin-bottom: 0.25rem;
  font-weight: 700;
}

.choice {
  display: inline-flex;
  gap: 0.4rem;
  align-items: center;
  min-height: 44px;
}

.range {
  display: grid;
  gap: 0.25rem;
  font-weight: 600;
}

h3 {
  margin: 0.5rem 0 0;
  font-size: 1rem;
}
</style>
