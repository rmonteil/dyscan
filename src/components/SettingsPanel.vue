<script setup lang="ts">
import { ref } from 'vue'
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

const { t } = useI18n()
const store = useSettingsStore()
const presetName = ref('')

/** A paper colour only shows on a plain background, so choosing one turns it on. */
function choosePaper(color: PaperColor): void {
  store.settings.paperColor = color
  if (color !== 'original') store.settings.plainBackground = true
}

function save(): void {
  store.savePreset(presetName.value)
  presetName.value = ''
}
</script>

<template>
  <section class="settings-panel" :aria-label="t('settings.title')">
    <h3 class="first">{{ t('settings.presets.title') }}</h3>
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
          <span class="preset-name" :style="{ fontFamily: FONT_FAMILIES[preset.settings.font] }">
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

    <h3>{{ t('settings.adjust') }}</h3>
    <fieldset>
      <legend>{{ t('settings.font') }}</legend>
      <label v-for="font in READING_FONTS" :key="font" class="choice">
        <input v-model="store.settings.font" type="radio" name="font" :value="font" />
        <span :style="{ fontFamily: FONT_FAMILIES[font] }">{{ FONT_LABELS[font] }}</span>
      </label>
    </fieldset>

    <label class="range">
      <span>{{ t('settings.letterSpacing') }}</span>
      <input
        v-model.number="store.settings.letterSpacing"
        type="range"
        min="0"
        max="0.3"
        step="0.025"
      />
    </label>
    <label class="range">
      <span>{{ t('settings.wordSpacing') }}</span>
      <input v-model.number="store.settings.wordSpacing" type="range" min="0" max="1" step="0.05" />
    </label>
    <label class="range">
      <span>{{ t('settings.lineSpacing') }}</span>
      <input
        v-model.number="store.settings.lineSpacing"
        type="range"
        min="1"
        max="2.5"
        step="0.1"
      />
    </label>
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
        <input v-model="store.settings.textColor" type="radio" name="text-color" :value="color" />
        <span
          class="dot"
          :class="{ original: color === 'original' }"
          :style="color === 'original' ? {} : { background: TEXT_COLOR_VALUES[color] }"
          aria-hidden="true"
        ></span>
        <span>{{ t(`settings.textColors.${color}`) }}</span>
      </label>
    </fieldset>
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
    <label class="choice">
      <input v-model="store.settings.keepTextSize" type="checkbox" />
      <span>{{ t('settings.keepTextSize') }}</span>
    </label>

    <h3>{{ t('settings.wholePage') }}</h3>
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
          :style="tint === 'none' ? {} : { background: `rgb(${PAGE_TINT_VALUES[tint].join(' ')})` }"
          aria-hidden="true"
        ></span>
        <span>{{ t(`settings.pageTints.${tint}`) }}</span>
      </label>
    </fieldset>
    <label class="range">
      <span>{{ t('settings.brightness') }}</span>
      <input
        v-model.number="store.settings.brightness"
        type="range"
        min="-0.5"
        max="0.5"
        step="0.05"
      />
    </label>
    <label class="range">
      <span>{{ t('settings.contrast') }}</span>
      <input
        v-model.number="store.settings.contrast"
        type="range"
        min="-0.5"
        max="0.5"
        step="0.05"
      />
    </label>
    <label class="choice">
      <input v-model="store.settings.darkPage" type="checkbox" />
      <span>{{ t('settings.darkPage') }}</span>
    </label>
    <label class="choice">
      <input v-model="store.settings.grayscale" type="checkbox" />
      <span>{{ t('settings.grayscale') }}</span>
    </label>

    <h3>{{ t('settings.readingView') }}</h3>
    <label class="range">
      <span>{{ t('settings.readingSize') }}</span>
      <input
        v-model.number="store.settings.readingSize"
        type="range"
        min="0.875"
        max="2.5"
        step="0.125"
      />
    </label>
    <fieldset>
      <legend>{{ t('settings.theme') }}</legend>
      <label v-for="theme in READING_THEMES" :key="theme" class="choice">
        <input v-model="store.settings.theme" type="radio" name="theme" :value="theme" />
        <span>{{ t(`settings.themes.${theme}`) }}</span>
      </label>
    </fieldset>

    <label class="range">
      <span>{{ t('settings.speechRate') }}</span>
      <input
        v-model.number="store.settings.speechRate"
        type="range"
        min="0.5"
        max="1.5"
        step="0.1"
      />
    </label>

    <button type="button" class="button link" @click="store.reset()">
      {{ t('settings.reset') }}
    </button>
  </section>
</template>

<style scoped>
.settings-panel {
  display: grid;
  gap: 0.75rem;
  padding: 1.25rem;
  border-radius: var(--radius);
  background: var(--color-surface);
  box-shadow: var(--shadow-soft);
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

h3 {
  margin: 0.5rem 0 0;
  font-size: 1rem;
}

h3.first {
  margin-top: 0;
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

.sources summary {
  min-height: 44px;
  align-content: center;
  cursor: pointer;
  font-weight: 600;
}

.sources ul {
  display: grid;
  gap: 0.35rem;
  margin: 0;
  padding-inline-start: 1.25rem;
}
</style>
