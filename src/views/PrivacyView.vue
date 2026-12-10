<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
const sections = ['device', 'text', 'network', 'delete', 'account'] as const
</script>

<template>
  <section class="privacy">
    <h1>{{ t('privacy.title') }}</h1>
    <p>{{ t('privacy.intro') }}</p>
    <template v-for="section in sections" :key="section">
      <h2>{{ t(`privacy.${section}.title`) }}</h2>
      <p>{{ t(`privacy.${section}.body`) }}</p>
    </template>
  </section>
</template>

<style scoped>
.privacy h2 {
  margin-top: 1.5rem;
  font-size: 1.15rem;
}
</style>
