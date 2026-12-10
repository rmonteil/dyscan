<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import afterEn from '@/assets/example/after-en.webp'
import afterFr from '@/assets/example/after-fr.webp'
import beforeEn from '@/assets/example/before-en.webp'
import beforeFr from '@/assets/example/before-fr.webp'

/** The same worksheet before and after Dyscan, made by the app itself from a sample page. */
const IMAGES = {
  en: { before: beforeEn, after: afterEn },
  fr: { before: beforeFr, after: afterFr },
} as const

const { t, locale } = useI18n()
const position = ref(50)
const images = computed(() => (locale.value === 'fr' ? IMAGES.fr : IMAGES.en))
</script>

<template>
  <section class="example card" aria-labelledby="example-title">
    <h2 id="example-title">{{ t('example.title') }}</h2>
    <p class="hint">{{ t('example.hint') }}</p>
    <div class="compare" :style="{ '--position': `${String(position)}%` }">
      <img :src="images.after" :alt="t('example.afterAlt')" width="760" height="270" />
      <img
        class="before"
        :src="images.before"
        :alt="t('example.beforeAlt')"
        width="760"
        height="270"
      />
      <span class="tag before-tag" aria-hidden="true">{{ t('example.before') }}</span>
      <span class="tag after-tag" aria-hidden="true">{{ t('example.after') }}</span>
      <input
        v-model.number="position"
        type="range"
        min="0"
        max="100"
        :aria-label="t('example.slider')"
        :aria-valuetext="t('example.sliderValue', { percent: position })"
      />
      <span class="divider" aria-hidden="true"><span class="knob">⇆</span></span>
    </div>
  </section>
</template>

<style scoped>
.example {
  margin-top: 2.5rem;
}

h2 {
  margin: 0;
  font-size: 1.3rem;
}

.hint {
  margin: 0.25rem 0 1rem;
  color: var(--color-text-soft);
}

.compare {
  position: relative;
  overflow: hidden;
  border-radius: 0.9rem;
  border: 2px solid var(--color-line);
}

.compare img {
  display: block;
  width: 100%;
  height: auto;
}

.compare .before {
  position: absolute;
  inset: 0;
  clip-path: inset(0 calc(100% - var(--position)) 0 0);
}

.tag {
  position: absolute;
  bottom: 0.5rem;
  padding: 0.1rem 0.7rem;
  border-radius: 999px;
  font-size: 0.85rem;
  font-weight: 700;
}

.before-tag {
  left: 0.5rem;
  background: #2a2340;
  color: #fff;
}

.after-tag {
  right: 0.5rem;
  background: #6d28d9;
  color: #fff;
}

.divider {
  position: absolute;
  top: 0;
  bottom: 0;
  left: var(--position);
  width: 4px;
  background: #ff9b73;
  transform: translateX(-50%);
  pointer-events: none;
}

.knob {
  position: absolute;
  top: 50%;
  left: 50%;
  display: grid;
  place-items: center;
  width: 2.5rem;
  height: 2.5rem;
  border: 3px solid #fff;
  border-radius: 50%;
  background: #c2410c;
  color: #fff;
  font-size: 1.1rem;
  font-weight: 700;
  transform: translate(-50%, -50%);
  box-shadow: 0 2px 8px rgb(0 0 0 / 25%);
}

input[type='range'] {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  margin: 0;
  opacity: 0;
  cursor: ew-resize;
}

input[type='range']:focus-visible + .divider .knob {
  outline: 3px solid var(--color-focus);
  outline-offset: 3px;
}
</style>
