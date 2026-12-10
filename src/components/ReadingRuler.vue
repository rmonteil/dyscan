<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { storedChoice } from '@/lib/storedRef'

/**
 * A reading ruler: the screen is dimmed except for a band of a few lines, which follows the
 * mouse, or is dragged by its handle with a finger, or moved with the arrow keys.
 */
const { t } = useI18n()
/** Centre of the band, in pixels from the top of the window. */
const y = ref(window.innerHeight / 3)
/**
 * The window can show one, two or three lines: orthoptists use reading windows of different
 * heights, a narrow one hiding the lines around the one being read.
 */
const LINE_CHOICES = [1, 2, 3] as const
const BAND_HEIGHTS: Record<(typeof LINE_CHOICES)[number], number> = { 1: 52, 2: 76, 3: 100 }
const lines = storedChoice('dyscan.rulerLines', LINE_CHOICES, 3)
const band = computed(() => BAND_HEIGHTS[lines.value])
const KEY_STEP = 24

const clamp = (value: number) =>
  Math.min(Math.max(value, band.value / 2), window.innerHeight - band.value / 2)

function chooseLines(count: (typeof LINE_CHOICES)[number]): void {
  lines.value = count
  y.value = clamp(y.value)
}

function onMouseMove(event: PointerEvent): void {
  if (event.pointerType === 'mouse') y.value = clamp(event.clientY)
}

function onHandleDown(event: PointerEvent): void {
  ;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
}

function onHandleMove(event: PointerEvent): void {
  if ((event.currentTarget as HTMLElement).hasPointerCapture(event.pointerId)) {
    y.value = clamp(event.clientY)
  }
}

function onKeyDown(event: KeyboardEvent): void {
  const step = event.key === 'ArrowUp' ? -KEY_STEP : event.key === 'ArrowDown' ? KEY_STEP : 0
  if (!step) return
  event.preventDefault()
  y.value = clamp(y.value + step)
}

onMounted(() => {
  window.addEventListener('pointermove', onMouseMove)
})
onBeforeUnmount(() => {
  window.removeEventListener('pointermove', onMouseMove)
})
</script>

<template>
  <div class="ruler no-print" aria-hidden="false">
    <div class="shade" :style="{ top: '0', height: `${String(y - band / 2)}px` }"></div>
    <div class="band" :style="{ top: `${String(y - band / 2)}px`, height: `${String(band)}px` }">
      <div class="sizes" role="group" :aria-label="t('ruler.height')">
        <button
          v-for="count in LINE_CHOICES"
          :key="count"
          type="button"
          class="size"
          :aria-pressed="lines === count"
          :aria-label="t('ruler.lines', { n: count }, count)"
          @click="chooseLines(count)"
        >
          <span class="bars" aria-hidden="true"><i v-for="bar in count" :key="bar"></i></span>
        </button>
      </div>
      <button
        type="button"
        class="handle"
        :aria-label="t('ruler.handle')"
        @pointerdown="onHandleDown"
        @pointermove="onHandleMove"
        @keydown="onKeyDown"
      >
        <span aria-hidden="true">⇕</span>
      </button>
    </div>
    <div class="shade" :style="{ top: `${String(y + band / 2)}px`, bottom: '0' }"></div>
  </div>
</template>

<style scoped>
.ruler {
  position: fixed;
  inset: 0;
  z-index: 20;
  pointer-events: none;
}

.shade {
  position: absolute;
  inset-inline: 0;
  background: rgb(20 16 40 / 55%);
}

.band {
  position: absolute;
  inset-inline: 0;
  border-block: 3px solid #ffc93c;
}

.handle {
  position: absolute;
  inset-inline-end: 0.5rem;
  top: 50%;
  width: 48px;
  height: 48px;
  border: 0;
  border-radius: 50%;
  background: #ffc93c;
  color: #2b2b2b;
  font-size: 1.4rem;
  transform: translateY(-50%);
  cursor: grab;
  pointer-events: auto;
  touch-action: none;
}

.sizes {
  position: absolute;
  inset-inline-end: 3.75rem;
  top: 50%;
  display: flex;
  gap: 2px;
  padding: 2px;
  border-radius: 999px;
  background: #ffc93c;
  transform: translateY(-50%);
  pointer-events: auto;
}

.size {
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: transparent;
  color: #2b2b2b;
  cursor: pointer;
}

.size[aria-pressed='true'] {
  background: #2b2b2b;
  color: #ffc93c;
}

.size:focus-visible {
  outline: 3px solid #6d28d9;
  outline-offset: 2px;
}

.bars {
  display: grid;
  gap: 3px;
  width: 18px;
}

.bars i {
  display: block;
  height: 3px;
  border-radius: 2px;
  background: currentColor;
}

.handle:focus-visible {
  outline: 3px solid #6d28d9;
  outline-offset: 2px;
}
</style>
