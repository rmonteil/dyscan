<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
</script>

<template>
  <section>
    <h2>{{ t('notFound.title') }}</h2>
    <RouterLink to="/">{{ t('notFound.backHome') }}</RouterLink>
  </section>
</template>
