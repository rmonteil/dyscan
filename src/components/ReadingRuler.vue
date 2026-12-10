<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'

/**
 * A reading ruler: the screen is dimmed except for a band of a few lines, which follows the
 * mouse, or is dragged by its handle with a finger, or moved with the arrow keys.
 */
const { t } = useI18n()
/** Centre of the band, in pixels from the top of the window. */
const y = ref(window.innerHeight / 3)
const BAND = 96
const KEY_STEP = 24

const clamp = (value: number) => Math.min(Math.max(value, BAND / 2), window.innerHeight - BAND / 2)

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
    <div class="shade" :style="{ top: '0', height: `${String(y - BAND / 2)}px` }"></div>
    <div class="band" :style="{ top: `${String(y - BAND / 2)}px`, height: `${String(BAND)}px` }">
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
    <div class="shade" :style="{ top: `${String(y + BAND / 2)}px`, bottom: '0' }"></div>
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

.handle:focus-visible {
  outline: 3px solid #6d28d9;
  outline-offset: 2px;
}
</style>
