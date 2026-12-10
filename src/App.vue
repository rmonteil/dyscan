<script setup lang="ts">
import AppLogo from '@/components/AppLogo.vue'
import LocaleSwitcher from '@/components/LocaleSwitcher.vue'
</script>

<template>
  <header class="app-header">
    <RouterLink to="/" class="brand" aria-label="Dyscan"><AppLogo /></RouterLink>
    <LocaleSwitcher />
  </header>
  <main class="app-main">
    <RouterView />
  </main>
</template>
