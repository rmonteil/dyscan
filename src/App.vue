<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import AppLogo from '@/components/AppLogo.vue'
import LocaleSwitcher from '@/components/LocaleSwitcher.vue'

const { t } = useI18n()
</script>

<template>
  <header class="app-header">
    <RouterLink to="/" class="brand" aria-label="Dyscan"><AppLogo /></RouterLink>
    <LocaleSwitcher />
  </header>
  <main class="app-main">
    <RouterView />
  </main>
  <footer class="app-footer no-print">
    <RouterLink :to="{ name: 'privacy' }">{{ t('footer.privacy') }}</RouterLink>
    <span aria-hidden="true">·</span>
    <a href="https://github.com/rmonteil/dyscan" rel="noopener">{{ t('footer.source') }}</a>
  </footer>
</template>
