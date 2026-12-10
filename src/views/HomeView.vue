<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
</script>

<template>
  <section class="home">
    <p class="tagline">{{ t('home.tagline') }}</p>
    <p>{{ t('home.comingSoon') }}</p>
  </section>
</template>

<style scoped>
.tagline {
  font-size: 1.25rem;
  font-weight: 600;
}
</style>
