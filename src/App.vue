<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { SUPPORTED_LOCALES, saveLocale, type Locale } from './i18n'

const { t, locale } = useI18n()

function onLocaleChange(event: Event): void {
  const value = (event.target as HTMLSelectElement).value as Locale
  locale.value = value
  saveLocale(value)
}
</script>

<template>
  <main class="home">
    <h1>Dyscan</h1>
    <p class="tagline">{{ t('app.tagline') }}</p>
    <p>{{ t('app.comingSoon') }}</p>
    <label class="language">
      {{ t('app.language') }}
      <select :value="locale" @change="onLocaleChange">
        <option v-for="code in SUPPORTED_LOCALES" :key="code" :value="code">
          {{ code === 'en' ? 'English' : 'Français' }}
        </option>
      </select>
    </label>
  </main>
</template>
