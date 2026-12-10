<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import AddPagesButtons from '@/components/AddPagesButtons.vue'
import AppIcon from '@/components/AppIcon.vue'
import ConversionExample from '@/components/ConversionExample.vue'
import DocumentHistory from '@/components/DocumentHistory.vue'
import HeroIllustration from '@/components/HeroIllustration.vue'
import { useBatchStore } from '@/stores/batch'

const { t } = useI18n()
const router = useRouter()
const batch = useBatchStore()

const features = [
  { icon: 'camera', key: 'snap', color: 'sun' },
  { icon: 'type', key: 'font', color: 'mint' },
  { icon: 'lock', key: 'private', color: 'sky' },
] as const

async function onFiles(files: File[]): Promise<void> {
  await router.push({ name: 'batch' })
  await batch.addFiles(files)
}
</script>

<template>
  <section class="home">
    <div class="hero">
      <HeroIllustration />
      <h1 class="tagline">{{ t('home.tagline') }}</h1>
      <p class="intro">{{ t('home.intro') }}</p>
    </div>

    <AddPagesButtons @files="onFiles" />

    <DocumentHistory />

    <ConversionExample />

    <ul class="features">
      <li v-for="feature in features" :key="feature.key" class="feature card">
        <span class="bubble" :class="feature.color"><AppIcon :name="feature.icon" /></span>
        <span>
          <strong>{{ t(`home.features.${feature.key}.title`) }}</strong>
          <span class="feature-text">{{ t(`home.features.${feature.key}.text`) }}</span>
        </span>
      </li>
    </ul>

    <p class="privacy">
      {{ t('home.privacy') }}
      <RouterLink :to="{ name: 'privacy' }">{{ t('home.privacyLink') }}</RouterLink>
    </p>
  </section>
</template>

<style scoped>
.hero {
  text-align: center;
}

.tagline {
  margin: 1rem 0 0.5rem;
  font-size: clamp(1.6rem, 6vw, 2.2rem);
  color: var(--color-text);
}

.intro {
  margin: 0 0 1.5rem;
  /* Body text is left-aligned, never centred or justified (BDA style guide). */
  text-align: start;
  color: var(--color-text-soft);
  font-size: 1.05rem;
}

.features {
  display: grid;
  gap: 0.75rem;
  padding: 0;
  margin: 2.5rem 0 0;
  list-style: none;
}

.feature {
  display: flex;
  align-items: center;
  gap: 1rem;
}

.feature strong {
  display: block;
}

.feature-text {
  display: block;
  color: var(--color-text-soft);
  font-size: 0.95rem;
}

.bubble {
  display: grid;
  flex: none;
  place-items: center;
  width: 3rem;
  height: 3rem;
  border-radius: 1rem;
  color: #2a2340;
}

.bubble svg {
  width: 1.6rem;
  height: 1.6rem;
}

.bubble.sun {
  background: #ffc93c;
  transform: rotate(-4deg);
}

.bubble.mint {
  background: #7fe0cb;
  transform: rotate(3deg);
}

.bubble.sky {
  background: #a9d4ff;
  transform: rotate(-2deg);
}

.privacy {
  margin-top: 1.5rem;
  font-size: 0.9rem;
  color: var(--color-text-soft);
}
</style>
