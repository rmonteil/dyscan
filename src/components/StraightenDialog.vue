<script setup lang="ts">
import { computed, ref, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { FULL_QUAD, type Point, type Quad } from '@/lib/geometry'

/**
 * Lets the reader place the four corners of a sheet photographed at an angle, by touch,
 * mouse or keyboard, so the page can be flattened. The corners start on the sheet found
 * automatically, when one was found.
 */
const props = defineProps<{
  /** The page image, or null when the dialog is closed. */
  imageUrl: string | null
  /** Corners found automatically, or null. */
  detected: Quad | null
  title: string
}>()
const emit = defineEmits<{ apply: [quad: Quad]; close: [] }>()

const CORNERS = ['topLeft', 'topRight', 'bottomRight', 'bottomLeft'] as const
const KEY_STEP = 0.01

const { t } = useI18n()
const dialog = useTemplateRef<HTMLDialogElement>('dialog')
const frame = useTemplateRef<HTMLDivElement>('frame')
const quad = ref<Quad>(copy(FULL_QUAD))

function copy(value: Quad): Quad {
  return value.map((point) => ({ ...point })) as Quad
}

watch(
  () => [props.imageUrl, props.detected] as const,
  ([url, detected], previous) => {
    if (url === null) {
      dialog.value?.close()
      return
    }
    quad.value = copy(detected ?? FULL_QUAD)
    if (previous[0] === null) dialog.value?.showModal()
  },
  { flush: 'post' },
)

const clamp = (value: number) => Math.min(Math.max(value, 0), 1)
const percent = (value: number) => `${String(value * 100)}%`

function move(index: number, point: Point): void {
  const next = copy(quad.value)
  next[index] = { x: clamp(point.x), y: clamp(point.y) }
  quad.value = next
}

function framePoint(event: PointerEvent): Point | null {
  if (!frame.value) return null
  const bounds = frame.value.getBoundingClientRect()
  return {
    x: (event.clientX - bounds.left) / bounds.width,
    y: (event.clientY - bounds.top) / bounds.height,
  }
}

function onPointerDown(event: PointerEvent): void {
  ;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
}

function onPointerMove(index: number, event: PointerEvent): void {
  const target = event.currentTarget as HTMLElement
  const point = framePoint(event)
  if (!target.hasPointerCapture(event.pointerId) || !point) return
  move(index, point)
}

const KEY_MOVES: Readonly<Record<string, [number, number]>> = {
  ArrowLeft: [-KEY_STEP, 0],
  ArrowRight: [KEY_STEP, 0],
  ArrowUp: [0, -KEY_STEP],
  ArrowDown: [0, KEY_STEP],
}

function onKeyDown(index: number, event: KeyboardEvent): void {
  const step = KEY_MOVES[event.key]
  const point = quad.value[index]
  if (!step || !point) return
  event.preventDefault()
  move(index, { x: point.x + step[0], y: point.y + step[1] })
}

const outline = computed(() =>
  quad.value.map((point) => `${String(point.x * 100)},${String(point.y * 100)}`).join(' '),
)

/** A sheet whose corners cross over, or that is tiny, cannot be flattened. */
const valid = computed(() => {
  const points = quad.value
  let sign = 0
  for (let index = 0; index < 4; index++) {
    const a = points[index]
    const b = points[(index + 1) % 4]
    const c = points[(index + 2) % 4]
    if (!a || !b || !c) return false
    const cross = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x)
    if (Math.abs(cross) < 1e-4) return false
    if (sign === 0) sign = Math.sign(cross)
    else if (Math.sign(cross) !== sign) return false
  }
  return true
})

function apply(): void {
  emit('apply', copy(quad.value))
}
</script>

<template>
  <dialog ref="dialog" class="straighten-dialog" :aria-label="title" @close="emit('close')">
    <form method="dialog" @submit.prevent="apply">
      <h2>{{ title }}</h2>
      <p class="hint">
        {{ detected ? t('straighten.hintDetected') : t('straighten.hint') }}
      </p>
      <div v-if="imageUrl" ref="frame" class="frame">
        <img :src="imageUrl" alt="" draggable="false" />
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <polygon :points="outline" />
        </svg>
        <button
          v-for="(corner, index) in CORNERS"
          :key="corner"
          type="button"
          class="handle"
          :style="{ left: percent(quad[index]?.x ?? 0), top: percent(quad[index]?.y ?? 0) }"
          :aria-label="t(`area.corners.${corner}`)"
          :data-testid="`straighten-${corner}`"
          @pointerdown="onPointerDown"
          @pointermove="onPointerMove(index, $event)"
          @keydown="onKeyDown(index, $event)"
        ></button>
      </div>
      <div class="actions">
        <button type="button" class="button link" @click="quad = copy(FULL_QUAD)">
          {{ t('straighten.wholeImage') }}
        </button>
        <button type="button" class="button" @click="emit('close')">{{ t('area.cancel') }}</button>
        <button type="submit" class="button primary" :disabled="!valid">
          {{ t('straighten.apply') }}
        </button>
      </div>
    </form>
  </dialog>
</template>

<style scoped>
.straighten-dialog {
  width: min(40rem, calc(100vw - 1rem));
  max-height: calc(100dvh - 1rem);
  border: 0;
  border-radius: var(--radius);
  background: var(--color-surface);
  box-shadow: var(--shadow-soft);
  color: var(--color-text);
}

.straighten-dialog::backdrop {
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

.frame img {
  display: block;
  max-width: 100%;
  max-height: 60dvh;
}

svg {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  overflow: visible;
  pointer-events: none;
}

polygon {
  fill: rgb(255 201 60 / 18%);
  stroke: var(--color-accent);
  stroke-width: 2px;
  vector-effect: non-scaling-stroke;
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
