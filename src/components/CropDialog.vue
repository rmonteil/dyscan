<script setup lang="ts">
import { computed, ref, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { clampCrop, FULL_CROP, MIN_CROP, type CropRect } from '@/lib/image'

/** The page to crop, or null when the dialog is closed. */
const props = defineProps<{ imageUrl: string | null; pageNumber: number }>()
const emit = defineEmits<{ apply: [rect: CropRect]; close: [] }>()

type Corner = 'topLeft' | 'topRight' | 'bottomLeft' | 'bottomRight'
const CORNERS: readonly Corner[] = ['topLeft', 'topRight', 'bottomLeft', 'bottomRight']
/** How far an arrow key moves a corner, as a fraction of the image. */
const KEY_STEP = 0.01

const { t } = useI18n()
const dialog = useTemplateRef<HTMLDialogElement>('dialog')
const frame = useTemplateRef<HTMLDivElement>('frame')
const rect = ref<CropRect>({ ...FULL_CROP })

watch(
  () => props.imageUrl,
  (url) => {
    if (url === null) {
      dialog.value?.close()
      return
    }
    rect.value = { ...FULL_CROP }
    dialog.value?.showModal()
  },
  { flush: 'post' },
)

const percent = (value: number) => `${String(value * 100)}%`
const area = computed(() => ({
  left: percent(rect.value.x),
  top: percent(rect.value.y),
  width: percent(rect.value.width),
  height: percent(rect.value.height),
}))

/** Moves one corner to a point, keeping the opposite corner where it is. */
function moveCorner(corner: Corner, px: number, py: number): void {
  const { x, y, width, height } = rect.value
  let left = x
  let top = y
  let right = x + width
  let bottom = y + height
  const clampTo = (value: number) => Math.min(Math.max(value, 0), 1)
  if (corner === 'topLeft' || corner === 'bottomLeft')
    left = Math.min(clampTo(px), right - MIN_CROP)
  else right = Math.max(clampTo(px), left + MIN_CROP)
  if (corner === 'topLeft' || corner === 'topRight') top = Math.min(clampTo(py), bottom - MIN_CROP)
  else bottom = Math.max(clampTo(py), top + MIN_CROP)
  rect.value = clampCrop({ x: left, y: top, width: right - left, height: bottom - top })
}

function cornerPoint(corner: Corner): { x: number; y: number } {
  const { x, y, width, height } = rect.value
  return {
    x: corner === 'topLeft' || corner === 'bottomLeft' ? x : x + width,
    y: corner === 'topLeft' || corner === 'topRight' ? y : y + height,
  }
}

function onPointerDown(event: PointerEvent): void {
  ;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
}

function onPointerMove(corner: Corner, event: PointerEvent): void {
  const target = event.currentTarget as HTMLElement
  if (!target.hasPointerCapture(event.pointerId) || !frame.value) return
  const bounds = frame.value.getBoundingClientRect()
  moveCorner(
    corner,
    (event.clientX - bounds.left) / bounds.width,
    (event.clientY - bounds.top) / bounds.height,
  )
}

const KEY_MOVES: Readonly<Record<string, [number, number]>> = {
  ArrowLeft: [-KEY_STEP, 0],
  ArrowRight: [KEY_STEP, 0],
  ArrowUp: [0, -KEY_STEP],
  ArrowDown: [0, KEY_STEP],
}

function onKeyDown(corner: Corner, event: KeyboardEvent): void {
  const move = KEY_MOVES[event.key]
  if (!move) return
  event.preventDefault()
  const point = cornerPoint(corner)
  moveCorner(corner, point.x + move[0], point.y + move[1])
}

const cornerStyle = (corner: Corner) => {
  const point = cornerPoint(corner)
  return { left: percent(point.x), top: percent(point.y) }
}

const isFull = computed(
  () =>
    rect.value.x === 0 && rect.value.y === 0 && rect.value.width === 1 && rect.value.height === 1,
)

function apply(): void {
  emit('apply', { ...rect.value })
}
</script>

<template>
  <dialog
    ref="dialog"
    class="crop-dialog"
    :aria-label="t('crop.title', { number: pageNumber })"
    @close="emit('close')"
  >
    <form method="dialog" @submit.prevent="apply">
      <h2>{{ t('crop.title', { number: pageNumber }) }}</h2>
      <p class="hint">{{ t('crop.hint') }}</p>
      <div v-if="imageUrl" ref="frame" class="frame">
        <div class="clip">
          <img :src="imageUrl" alt="" draggable="false" />
          <div class="area" :style="area" data-testid="crop-area"></div>
        </div>
        <button
          v-for="corner in CORNERS"
          :key="corner"
          type="button"
          class="handle"
          :style="cornerStyle(corner)"
          :aria-label="t(`crop.corners.${corner}`)"
          :data-testid="`crop-${corner}`"
          @pointerdown="onPointerDown"
          @pointermove="onPointerMove(corner, $event)"
          @keydown="onKeyDown(corner, $event)"
        ></button>
      </div>
      <div class="actions">
        <button
          type="button"
          class="button link"
          :disabled="isFull"
          @click="rect = { ...FULL_CROP }"
        >
          {{ t('crop.reset') }}
        </button>
        <button type="button" class="button" @click="emit('close')">{{ t('crop.cancel') }}</button>
        <button type="submit" class="button primary" :disabled="isFull">
          {{ t('crop.apply') }}
        </button>
      </div>
    </form>
  </dialog>
</template>

<style scoped>
.crop-dialog {
  width: min(40rem, calc(100vw - 1rem));
  max-height: calc(100dvh - 1rem);
  border: 0;
  border-radius: var(--radius);
  background: var(--color-surface);
  box-shadow: var(--shadow-soft);
  color: var(--color-text);
}

.crop-dialog::backdrop {
  background: rgb(0 0 0 / 60%);
}

h2 {
  margin-top: 0;
  font-size: 1.2rem;
}

.hint {
  font-size: 0.9rem;
}

.frame {
  position: relative;
  width: fit-content;
  margin: 1.5rem auto;
  touch-action: none;
  user-select: none;
}

.clip {
  position: relative;
  overflow: hidden;
}

.frame img {
  display: block;
  max-width: 100%;
  max-height: 60dvh;
}

.area {
  position: absolute;
  outline: 2px solid var(--color-accent);
  box-shadow: 0 0 0 100vmax rgb(0 0 0 / 50%);
  pointer-events: none;
}

.handle {
  position: absolute;
  width: 44px;
  height: 44px;
  padding: 0;
  border: 0;
  background: transparent;
  transform: translate(-50%, -50%);
  cursor: grab;
  touch-action: none;
}

.handle::after {
  content: '';
  position: absolute;
  inset: 12px;
  border: 3px solid var(--color-bg);
  border-radius: 50%;
  background: var(--color-accent);
}

.handle:focus-visible {
  outline: 3px solid var(--color-accent);
  outline-offset: 2px;
  border-radius: 50%;
}

.actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 0.5rem;
}
</style>
