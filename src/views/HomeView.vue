<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import AddPagesButtons from '@/components/AddPagesButtons.vue'
import DocumentHistory from '@/components/DocumentHistory.vue'
import { useBatchStore } from '@/stores/batch'

const { t } = useI18n()
const router = useRouter()
const batch = useBatchStore()

async function onFiles(files: File[]): Promise<void> {
  await router.push({ name: 'batch' })
  await batch.addFiles(files)
}
</script>

<template>
  <section class="home">
    <h1 class="tagline">{{ t('home.tagline') }}</h1>
    <p>{{ t('home.intro') }}</p>
    <AddPagesButtons @files="onFiles" />
    <p class="privacy">
      {{ t('home.privacy') }}
      <RouterLink :to="{ name: 'privacy' }">{{ t('home.privacyLink') }}</RouterLink>
    </p>
    <DocumentHistory />
  </section>
</template>

<style scoped>
.tagline {
  font-size: 1.5rem;
  line-height: 1.3;
}

.privacy {
  margin-top: 1.5rem;
  font-size: 0.9rem;
  opacity: 0.8;
}
</style>
