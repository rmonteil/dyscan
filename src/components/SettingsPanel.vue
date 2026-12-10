<script setup lang="ts">
import { onMounted, ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'
import AppIcon from '@/components/AppIcon.vue'
import { BUILT_IN_PRESET_IDS, BUILT_IN_PRESETS, matchesPreset } from '@/render/presets'
import {
  FONT_FAMILIES,
  FONT_LABELS,
  PAGE_TINT_VALUES,
  PAGE_TINTS,
  PAPER_COLOR_VALUES,
  PAPER_COLORS,
  READING_FONTS,
  READING_THEMES,
  TEXT_COLORINGS,
  TEXT_COLOR_VALUES,
  TEXT_COLORS,
  type PaperColor,
} from '@/render/settings'
import { useSettingsStore } from '@/stores/settings'

const { t, locale } = useI18n()
const store = useSettingsStore()
const emit = defineEmits<{ close: [] }>()

/**
 * One group of settings at a time, in tabs, so the panel stays short on a phone and the page
 * above it stays in view while the reader adjusts it.
 */
const TABS = ['presets', 'text', 'colors', 'aids', 'page', 'reading'] as const
type Tab = (typeof TABS)[number]
const tab = ref<Tab>('presets')

/** Arrow keys, Home and End move between tabs (ARIA tabs pattern). */
function onTabKey(event: KeyboardEvent): void {
  const index = TABS.indexOf(tab.value)
  const next =
    event.key === 'ArrowRight'
      ? (index + 1) % TABS.length
      : event.key === 'ArrowLeft'
        ? (index - 1 + TABS.length) % TABS.length
        : event.key === 'Home'
          ? 0
          : event.key === 'End'
            ? TABS.length - 1
            : -1
  if (next < 0) return
  event.preventDefault()
  tab.value = TABS[next] ?? 'presets'
  document.getElementById(`settings-tab-${tab.value}`)?.focus()
}

const sheet = useTemplateRef<HTMLElement>('sheet')
onMounted(() => {
  sheet.value?.focus()
})
const presetName = ref('')

/** A paper colour only shows on a plain background, so choosing one turns it on. */
function choosePaper(color: PaperColor): void {
  store.settings.paperColor = color
  if (color !== 'original') store.settings.plainBackground = true
}

/** Slider values, shown next to their label so a setting found with a child can be noted. */
const number = (value: number, digits: number) =>
  new Intl.NumberFormat(locale.value, {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value)
const formatEm = (value: number) => `${number(value, 2)} em`
const formatTimes = (value: number) => `× ${number(value, 1)}`
const formatShift = (value: number) =>
  `${value > 0 ? '+' : ''}${number(Math.round(value * 100), 0)} %`
const formatPx = (rem: number) => `${number(rem * 16, 0)} px`

function save(): void {
  store.savePreset(presetName.value)
  presetName.value = ''
}
</script>

<template>
  <section
    ref="sheet"
    class="settings-panel"
    :aria-labelledby="'settings-title'"
    tabindex="-1"
    @keydown.esc="emit('close')"
  >
    <header class="sheet-header">
      <span class="grip" aria-hidden="true"></span>
      <h2 id="settings-title">{{ t('settings.title') }}</h2>
      <button type="button" class="close" :aria-label="t('settings.close')" @click="emit('close')">
        <AppIcon name="close" />
      </button>
    </header>

    <div class="tabs" role="tablist" :aria-label="t('settings.title')" @keydown="onTabKey">
      <button
        v-for="id in TABS"
        :id="`settings-tab-${id}`"
        :key="id"
        type="button"
        role="tab"
        class="tab"
        :aria-selected="tab === id"
        :aria-controls="`settings-panel-${id}`"
        :tabindex="tab === id ? 0 : -1"
        @click="tab = id"
      >
        {{ t(`settings.sections.${id}`) }}
      </button>
    </div>

    <div class="sheet-body">
      <div
        v-show="tab === 'presets'"
        id="settings-panel-presets"
        class="tab-panel"
        role="tabpanel"
        aria-labelledby="settings-tab-presets"
      >
        <p class="tab-hint">{{ t('settings.presets.hint') }}</p>
        <ul class="presets" role="list">
          <li v-for="id in BUILT_IN_PRESET_IDS" :key="id">
            <button
              type="button"
              class="preset"
              :aria-pressed="matchesPreset(store.settings, BUILT_IN_PRESETS[id])"
              @click="store.apply(BUILT_IN_PRESETS[id])"
            >
              <span
                class="preset-name"
                :style="{ fontFamily: FONT_FAMILIES[BUILT_IN_PRESETS[id].font] }"
              >
                {{ t(`settings.presets.builtIn.${id}.name`) }}
              </span>
              <span class="preset-description">
                {{ t(`settings.presets.builtIn.${id}.description`) }}
              </span>
            </button>
          </li>
          <li v-for="preset in store.presets" :key="preset.id" class="personal">
            <button
              type="button"
              class="preset"
              :aria-pressed="matchesPreset(store.settings, preset.settings)"
              @click="store.apply(preset.settings)"
            >
              <span
                class="preset-name"
                :style="{ fontFamily: FONT_FAMILIES[preset.settings.font] }"
              >
                {{ preset.name }}
              </span>
              <span class="preset-description">{{ t('settings.presets.personal') }}</span>
            </button>
            <button
              type="button"
              class="button delete"
              :aria-label="t('settings.presets.delete', { name: preset.name })"
              @click="store.deletePreset(preset.id)"
            >
              <AppIcon name="trash" />
            </button>
          </li>
        </ul>
        <form class="save-preset" @submit.prevent="save">
          <label for="preset-name">{{ t('settings.presets.saveLabel') }}</label>
          <div class="save-row">
            <input
              id="preset-name"
              v-model="presetName"
              type="text"
              maxlength="40"
              autocomplete="off"
              :placeholder="t('settings.presets.namePlaceholder')"
            />
            <button type="submit" class="button" :disabled="!presetName.trim()">
              {{ t('settings.presets.save') }}
            </button>
          </div>
        </form>
        <details class="sources">
          <summary>{{ t('settings.presets.sourcesTitle') }}</summary>
          <ul>
            <li>
              <a
                href="https://www.w3.org/WAI/WCAG22/Understanding/text-spacing.html"
                target="_blank"
                rel="noopener"
                >WCAG 2.2, 1.4.12 Text Spacing</a
              >
            </li>
            <li>
              <a
                href="https://www.bdadyslexia.org.uk/advice/employers/creating-a-dyslexia-friendly-workplace/dyslexia-friendly-style-guide"
                target="_blank"
                rel="noopener"
                >British Dyslexia Association, Dyslexia Style Guide</a
              >
            </li>
            <li>
              <a href="https://doi.org/10.1073/pnas.1205566109" target="_blank" rel="noopener"
                >Zorzi et al. 2012, PNAS</a
              >
              — {{ t('settings.presets.sources.zorzi') }}
            </li>
            <li>
              <a href="https://doi.org/10.1145/2461121.2461125" target="_blank" rel="noopener"
                >Rello, Pielot, Marcos &amp; Carlini 2013</a
              >
              — {{ t('settings.presets.sources.size') }}
            </li>
            <li>
              <a href="https://doi.org/10.1145/2513383.2513447" target="_blank" rel="noopener"
                >Rello &amp; Baeza-Yates 2013</a
              >
              — {{ t('settings.presets.sources.fonts') }}
            </li>
            <li>
              <a href="https://doi.org/10.1145/3132525.3132546" target="_blank" rel="noopener"
                >Rello &amp; Bigham 2017</a
              >
              — {{ t('settings.presets.sources.colors') }}
            </li>
          </ul>
        </details>
      </div>

      <div
        v-show="tab === 'text'"
        id="settings-panel-text"
        class="tab-panel"
        role="tabpanel"
        aria-labelledby="settings-tab-text"
      >
        <fieldset>
          <legend>{{ t('settings.font') }}</legend>
          <label v-for="font in READING_FONTS" :key="font" class="choice">
            <input v-model="store.settings.font" type="radio" name="font" :value="font" />
            <span :style="{ fontFamily: FONT_FAMILIES[font] }">{{ FONT_LABELS[font] }}</span>
          </label>
        </fieldset>
        <div class="range">
          <span class="range-label">
            <label for="setting-letter-spacing">{{ t('settings.letterSpacing') }}</label>
            <output for="setting-letter-spacing">{{
              formatEm(store.settings.letterSpacing)
            }}</output>
          </span>
          <input
            id="setting-letter-spacing"
            v-model.number="store.settings.letterSpacing"
            type="range"
            min="0"
            max="0.3"
            step="0.025"
          />
        </div>
        <div class="range">
          <span class="range-label">
            <label for="setting-word-spacing">{{ t('settings.wordSpacing') }}</label>
            <output for="setting-word-spacing">{{ formatEm(store.settings.wordSpacing) }}</output>
          </span>
          <input
            id="setting-word-spacing"
            v-model.number="store.settings.wordSpacing"
            type="range"
            min="0"
            max="1"
            step="0.05"
          />
        </div>
        <div class="range">
          <span class="range-label">
            <label for="setting-line-spacing">{{ t('settings.lineSpacing') }}</label>
            <output for="setting-line-spacing">{{
              formatTimes(store.settings.lineSpacing)
            }}</output>
          </span>
          <input
            id="setting-line-spacing"
            v-model.number="store.settings.lineSpacing"
            type="range"
            min="1"
            max="2.5"
            step="0.1"
          />
        </div>
        <label class="choice">
          <input v-model="store.settings.keepTextSize" type="checkbox" />
          <span>{{ t('settings.keepTextSize') }}</span>
        </label>
      </div>

      <div
        v-show="tab === 'colors'"
        id="settings-panel-colors"
        class="tab-panel"
        role="tabpanel"
        aria-labelledby="settings-tab-colors"
      >
        <label class="choice">
          <input v-model="store.settings.plainBackground" type="checkbox" />
          <span>{{ t('settings.plainBackground') }}</span>
        </label>
        <fieldset>
          <legend>{{ t('settings.paperColor') }}</legend>
          <label v-for="color in PAPER_COLORS" :key="color" class="choice swatch">
            <input
              type="radio"
              name="paper-color"
              :value="color"
              :checked="store.settings.paperColor === color"
              @change="choosePaper(color)"
            />
            <span
              class="dot"
              :class="{ original: color === 'original' }"
              :style="color === 'original' ? {} : { background: PAPER_COLOR_VALUES[color] }"
              aria-hidden="true"
            ></span>
            <span>{{ t(`settings.paperColors.${color}`) }}</span>
          </label>
        </fieldset>
        <fieldset>
          <legend>{{ t('settings.textColor') }}</legend>
          <label v-for="color in TEXT_COLORS" :key="color" class="choice swatch">
            <input
              v-model="store.settings.textColor"
              type="radio"
              name="text-color"
              :value="color"
            />
            <span
              class="dot"
              :class="{ original: color === 'original' }"
              :style="color === 'original' ? {} : { background: TEXT_COLOR_VALUES[color] }"
              aria-hidden="true"
            ></span>
            <span>{{ t(`settings.textColors.${color}`) }}</span>
          </label>
        </fieldset>
      </div>

      <div
        v-show="tab === 'aids'"
        id="settings-panel-aids"
        class="tab-panel"
        role="tabpanel"
        aria-labelledby="settings-tab-aids"
      >
        <fieldset>
          <legend>{{ t('settings.textColoring') }}</legend>
          <label v-for="coloring in TEXT_COLORINGS" :key="coloring" class="choice">
            <input
              v-model="store.settings.textColoring"
              type="radio"
              name="text-coloring"
              :value="coloring"
            />
            <span>{{ t(`settings.textColorings.${coloring}`) }}</span>
          </label>
        </fieldset>
        <label class="choice">
          <input v-model="store.settings.lineStripes" type="checkbox" />
          <span>{{ t('settings.lineStripes') }}</span>
        </label>
      </div>

      <div
        v-show="tab === 'page'"
        id="settings-panel-page"
        class="tab-panel"
        role="tabpanel"
        aria-labelledby="settings-tab-page"
      >
        <label class="choice">
          <input v-model="store.settings.cleanPaper" type="checkbox" />
          <span>{{ t('settings.cleanPaper') }}</span>
        </label>
        <fieldset>
          <legend>{{ t('settings.pageTint') }}</legend>
          <label v-for="tint in PAGE_TINTS" :key="tint" class="choice swatch">
            <input v-model="store.settings.pageTint" type="radio" name="page-tint" :value="tint" />
            <span
              class="dot"
              :class="{ none: tint === 'none' }"
              :style="
                tint === 'none' ? {} : { background: `rgb(${PAGE_TINT_VALUES[tint].join(' ')})` }
              "
              aria-hidden="true"
            ></span>
            <span>{{ t(`settings.pageTints.${tint}`) }}</span>
          </label>
        </fieldset>
        <div class="range">
          <span class="range-label">
            <label for="setting-brightness">{{ t('settings.brightness') }}</label>
            <output for="setting-brightness">{{ formatShift(store.settings.brightness) }}</output>
          </span>
          <input
            id="setting-brightness"
            v-model.number="store.settings.brightness"
            type="range"
            min="-0.5"
            max="0.5"
            step="0.05"
          />
        </div>
        <div class="range">
          <span class="range-label">
            <label for="setting-contrast">{{ t('settings.contrast') }}</label>
            <output for="setting-contrast">{{ formatShift(store.settings.contrast) }}</output>
          </span>
          <input
            id="setting-contrast"
            v-model.number="store.settings.contrast"
            type="range"
            min="-0.5"
            max="0.5"
            step="0.05"
          />
        </div>
        <label class="choice">
          <input v-model="store.settings.darkPage" type="checkbox" />
          <span>{{ t('settings.darkPage') }}</span>
        </label>
        <label class="choice">
          <input v-model="store.settings.grayscale" type="checkbox" />
          <span>{{ t('settings.grayscale') }}</span>
        </label>
      </div>

      <div
        v-show="tab === 'reading'"
        id="settings-panel-reading"
        class="tab-panel"
        role="tabpanel"
        aria-labelledby="settings-tab-reading"
      >
        <div class="range">
          <span class="range-label">
            <label for="setting-reading-size">{{ t('settings.readingSize') }}</label>
            <output for="setting-reading-size">{{ formatPx(store.settings.readingSize) }}</output>
          </span>
          <input
            id="setting-reading-size"
            v-model.number="store.settings.readingSize"
            type="range"
            min="0.875"
            max="2.5"
            step="0.125"
          />
        </div>
        <fieldset>
          <legend>{{ t('settings.theme') }}</legend>
          <label v-for="theme in READING_THEMES" :key="theme" class="choice">
            <input v-model="store.settings.theme" type="radio" name="theme" :value="theme" />
            <span>{{ t(`settings.themes.${theme}`) }}</span>
          </label>
        </fieldset>
        <div class="range">
          <span class="range-label">
            <label for="setting-speech-rate">{{ t('settings.speechRate') }}</label>
            <output for="setting-speech-rate">{{ formatTimes(store.settings.speechRate) }}</output>
          </span>
          <input
            id="setting-speech-rate"
            v-model.number="store.settings.speechRate"
            type="range"
            min="0.5"
            max="1.5"
            step="0.1"
          />
        </div>
      </div>

      <button type="button" class="button link" @click="store.reset()">
        {{ t('settings.reset') }}
      </button>
    </div>
  </section>
</template>

<style scoped>
.settings-panel {
  position: fixed;
  inset-inline: 0;
  bottom: 0;
  z-index: 15;
  display: flex;
  flex-direction: column;
  width: min(100%, 44rem);
  max-height: min(58dvh, 34rem);
  margin-inline: auto;
  border-radius: var(--radius) var(--radius) 0 0;
  background: var(--color-surface);
  box-shadow: 0 -8px 30px light-dark(rgb(60 40 20 / 20%), rgb(0 0 0 / 55%));
}

.settings-panel:focus {
  outline: none;
}

.sheet-header {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.6rem 0.5rem 0 1.25rem;
  position: relative;
}

.grip {
  position: absolute;
  top: 0.4rem;
  left: 50%;
  width: 2.5rem;
  height: 0.3rem;
  border-radius: 999px;
  background: var(--color-line);
  transform: translateX(-50%);
}

.sheet-header h2 {
  flex: 1;
  margin: 0.4rem 0 0;
  font-size: 1.1rem;
}

.close {
  display: grid;
  place-items: center;
  width: 48px;
  height: 48px;
  border: 0;
  border-radius: 50%;
  background: transparent;
  color: inherit;
  cursor: pointer;
}

.close:hover,
.close:focus-visible {
  background: var(--color-bg);
}

.close :deep(svg) {
  width: 1.4rem;
  height: 1.4rem;
}

.tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem;
  padding: 0.4rem 1rem 0.6rem;
  border-bottom: 2px solid var(--color-line);
}

.tab {
  flex: 1 0 auto;
  min-height: 44px;
  padding: 0 0.75rem;
  border: 2px solid var(--color-line);
  border-radius: 999px;
  background: var(--color-bg);
  color: var(--color-text);
  font: inherit;
  font-size: 0.95rem;
  font-weight: 700;
  cursor: pointer;
}

.tab[aria-selected='true'] {
  border-color: var(--color-second);
  background: var(--color-second);
  color: light-dark(#fff, var(--night));
}

.sheet-body {
  display: grid;
  gap: 0.75rem;
  padding: 0.9rem 1.25rem max(1rem, env(safe-area-inset-bottom));
  overflow-y: auto;
  overscroll-behavior: contain;
}

.tab-panel {
  display: grid;
  gap: 0.75rem;
}

.tab-hint {
  margin: 0;
  color: var(--color-text-soft);
  font-size: 0.95rem;
}

@media (prefers-reduced-motion: no-preference) {
  .settings-panel {
    animation: rise 0.2s ease-out;
  }
}

@keyframes rise {
  from {
    transform: translateY(100%);
  }
}

input[type='range'] {
  width: 100%;
}

fieldset {
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem 1rem;
  margin: 0;
  padding: 0;
  border: 0;
}

legend {
  margin-bottom: 0.25rem;
  font-weight: 700;
}

.choice {
  display: inline-flex;
  gap: 0.4rem;
  align-items: center;
  min-height: 44px;
}

.dot {
  display: inline-block;
  width: 1.4rem;
  height: 1.4rem;
  border: 2px solid var(--color-line);
  border-radius: 50%;
}

.dot.none {
  background: linear-gradient(135deg, #fff 45%, #b42318 45% 55%, #fff 55%);
}

.dot.original {
  background: conic-gradient(#fdf6e3 0 25%, #dcebf7 0 50%, #edd1b0 0 75%, #dff3e4 0);
}

.range {
  display: grid;
  gap: 0.25rem;
  font-weight: 600;
}

.range-label {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 0 0.5rem;
}

.range output {
  font-variant-numeric: tabular-nums;
  color: var(--color-text-soft);
}

.presets {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(13rem, 1fr));
  gap: 0.5rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

.presets li {
  display: flex;
  gap: 0.25rem;
}

.preset {
  display: grid;
  flex: 1;
  gap: 0.15rem;
  min-height: 44px;
  padding: 0.6rem 0.8rem;
  border: 2px solid var(--color-line);
  border-radius: 1rem;
  background: var(--color-bg);
  color: inherit;
  font: inherit;
  text-align: start;
  cursor: pointer;
}

.preset[aria-pressed='true'] {
  border-color: var(--color-accent);
  box-shadow: inset 0 0 0 1px var(--color-accent);
}

.delete {
  padding: 0;
  min-width: 48px;
}

.preset-name {
  font-weight: 700;
}

.preset-description {
  font-size: 0.85rem;
  opacity: 0.8;
}

.save-preset {
  display: grid;
  gap: 0.25rem;
  font-weight: 600;
}

.save-row {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}

.save-row input {
  flex: 1 1 10rem;
  min-height: 44px;
  padding: 0 0.75rem;
  border: 2px solid var(--color-text-soft);
  border-radius: 999px;
  background: var(--color-bg);
  color: inherit;
  font: inherit;
}

.sources {
  font-size: 0.9rem;
}

.sources a {
  display: inline-block;
  min-height: 24px;
  padding-block: 0.15rem;
}

.sources summary {
  min-height: 44px;
  align-content: center;
  cursor: pointer;
  font-weight: 600;
}

.sources ul {
  display: grid;
  gap: 0.5rem;
  margin: 0;
  padding-inline-start: 1.25rem;
}
</style>
