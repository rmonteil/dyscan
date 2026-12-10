<script setup lang="ts">
import { nextTick, ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'
import AppIcon from './AppIcon.vue'

/** A page title that turns into a text field when tapped, to rename the document. */
const props = defineProps<{ title: string; placeholder: string }>()
const emit = defineEmits<{ rename: [title: string] }>()

const { t } = useI18n()
const editing = ref(false)
const draft = ref('')
const input = useTemplateRef<HTMLInputElement>('input')
let cancelled = false

async function start(): Promise<void> {
  draft.value = props.title
  cancelled = false
  editing.value = true
  await nextTick()
  input.value?.select()
}

function finish(): void {
  if (!editing.value) return
  editing.value = false
  const title = draft.value.trim()
  if (!cancelled && title && title !== props.title) emit('rename', title)
}

function cancel(): void {
  cancelled = true
  finish()
}
</script>

<template>
  <h1 class="editable-title">
    <input
      v-if="editing"
      ref="input"
      v-model="draft"
      type="text"
      :aria-label="t('document.renamePrompt')"
      enterkeyhint="done"
      @keydown.enter.prevent="finish"
      @keydown.esc.prevent="cancel"
      @blur="finish"
    />
    <button
      v-else
      type="button"
      class="title-button"
      :title="t('document.rename')"
      aria-describedby="rename-hint"
      @click="start"
    >
      <span>{{ title || placeholder }}</span>
      <AppIcon name="pencil" class="pencil" />
    </button>
  </h1>
  <p id="rename-hint" class="visually-hidden">{{ t('document.renameHint') }}</p>
</template>

<style scoped>
.editable-title {
  margin: 0.5rem 0 1rem;
}

.title-button {
  display: inline;
  padding: 0;
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
  text-align: start;
  cursor: text;
}

.title-button:hover span:first-child {
  text-decoration: underline wavy var(--color-accent) 2px;
  text-underline-offset: 0.25em;
}

.pencil {
  width: 0.8em;
  height: 0.8em;
  margin-inline-start: 0.35em;
  color: var(--color-text-soft);
  vertical-align: middle;
}

input {
  box-sizing: border-box;
  width: 100%;
  padding: 0.1em 0.3em;
  border: 2px solid var(--color-accent);
  border-radius: 0.5rem;
  background: var(--color-surface);
  color: inherit;
  font: inherit;
}
</style>
