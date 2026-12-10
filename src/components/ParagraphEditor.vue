<script setup lang="ts">
import { ref, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import AppIcon from './AppIcon.vue'

const props = withDefaults(
  defineProps<{
    text: string | null
    /** The reader moved the text somewhere else on the page. */
    placed?: boolean
    /** The reader chose to leave this part of the page as it is. */
    ignored?: boolean
  }>(),
  { placed: false, ignored: false },
)
const emit = defineEmits<{
  save: [text: string]
  close: []
  place: []
  unplace: []
  ignore: [ignored: boolean]
}>()

const { t } = useI18n()
const dialog = useTemplateRef<HTMLDialogElement>('dialog')
const draft = ref('')

watch(
  () => props.text,
  (text) => {
    if (text === null) {
      dialog.value?.close()
      return
    }
    draft.value = text
    dialog.value?.showModal()
  },
  { flush: 'post' },
)

function save(): void {
  emit('save', draft.value)
}
</script>

<template>
  <dialog ref="dialog" class="paragraph-editor" @close="emit('close')">
    <form method="dialog" @submit.prevent="save">
      <h2>{{ t('editor.title') }}</h2>
      <p class="hint">{{ t('editor.hint') }}</p>
      <label class="visually-hidden" for="paragraph-text">{{ t('editor.label') }}</label>
      <textarea
        id="paragraph-text"
        v-model="draft"
        rows="6"
        data-testid="paragraph-text"
      ></textarea>
      <div class="more">
        <button type="button" class="chip" @click="emit('place')">
          <AppIcon name="crop" />
          {{ t('editor.place') }}
        </button>
        <button v-if="placed" type="button" class="chip" @click="emit('unplace')">
          <AppIcon name="rotate" />
          {{ t('editor.unplace') }}
        </button>
        <button type="button" class="chip" @click="emit('ignore', !ignored)">
          <AppIcon :name="ignored ? 'sparkles' : 'close'" />
          {{ ignored ? t('editor.rewrite') : t('editor.ignore') }}
        </button>
      </div>
      <div class="actions">
        <button type="button" class="button" @click="emit('close')">
          {{ t('editor.cancel') }}
        </button>
        <button type="submit" class="button primary">{{ t('editor.save') }}</button>
      </div>
    </form>
  </dialog>
</template>

<style scoped>
.paragraph-editor {
  width: min(36rem, calc(100vw - 2rem));
  border: 0;
  border-radius: var(--radius);
  background: var(--color-surface);
  box-shadow: var(--shadow-soft);
  color: var(--color-text);
}

.paragraph-editor::backdrop {
  background: rgb(0 0 0 / 40%);
}

textarea {
  box-sizing: border-box;
  width: 100%;
  padding: 0.5rem;
  font: inherit;
  font-size: 1.1rem;
  line-height: 1.6;
}

.actions {
  display: flex;
  justify-content: flex-end;
  gap: 0.75rem;
  margin-top: 1rem;
}

.hint {
  margin-top: 0;
  font-size: 0.9rem;
  opacity: 0.8;
}
.more {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  margin: 0.75rem 0;
}

.chip {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  min-height: 44px;
  padding: 0.35rem 0.9rem;
  border: 2px solid var(--color-line);
  border-radius: 999px;
  background: var(--color-surface);
  color: var(--color-text);
  font: inherit;
  font-size: 0.95rem;
  font-weight: 600;
  cursor: pointer;
}

.chip:hover {
  border-color: var(--color-accent);
}

.chip svg {
  width: 1.2rem;
  height: 1.2rem;
}
</style>
