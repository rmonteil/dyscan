<script setup lang="ts">
import LocaleSwitcher from '@/components/LocaleSwitcher.vue'
</script>

<template>
  <header class="app-header">
    <RouterLink to="/" class="brand">Dyscan</RouterLink>
    <LocaleSwitcher />
  </header>
  <main class="app-main">
    <RouterView />
  </main>
</template>
