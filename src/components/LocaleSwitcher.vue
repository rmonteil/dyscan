<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { LOCALE_NAMES, SUPPORTED_LOCALES, isLocale, saveLocale } from '@/i18n'

const { t, locale } = useI18n()

function onChange(event: Event): void {
  const value = (event.target as HTMLSelectElement).value
  if (!isLocale(value)) return
  locale.value = value
  saveLocale(value)
}
</script>

<template>
  <label class="locale-switcher">
    <span class="visually-hidden">{{ t('app.language') }}</span>
    <select :value="locale" data-testid="locale-switcher" @change="onChange">
      <option v-for="code in SUPPORTED_LOCALES" :key="code" :value="code" :lang="code">
        {{ LOCALE_NAMES[code] }}
      </option>
    </select>
  </label>
</template>
