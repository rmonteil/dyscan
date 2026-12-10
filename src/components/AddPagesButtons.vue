<script setup lang="ts">
import { useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'
import AppIcon from './AppIcon.vue'

const props = withDefaults(defineProps<{ compact?: boolean }>(), { compact: false })
const emit = defineEmits<{ files: [files: File[]] }>()

const { t } = useI18n()
const cameraInput = useTemplateRef<HTMLInputElement>('camera')
const filesInput = useTemplateRef<HTMLInputElement>('files')

function onChange(event: Event): void {
  const input = event.target as HTMLInputElement
  const files = input.files ? [...input.files] : []
  input.value = ''
  if (files.length > 0) emit('files', files)
}
</script>

<template>
  <div class="add-pages" :class="{ compact: props.compact }">
    <button type="button" class="button primary" @click="cameraInput?.click()">
      <AppIcon name="camera" />
      {{ props.compact ? t('addPages.anotherPhoto') : t('addPages.takePhoto') }}
    </button>
    <button type="button" class="button" @click="filesInput?.click()">
      <AppIcon name="folder" />
      {{ t('addPages.importFiles') }}
    </button>
    <input
      ref="camera"
      class="visually-hidden"
      type="file"
      accept="image/*"
      capture="environment"
      tabindex="-1"
      aria-hidden="true"
      data-testid="camera-input"
      @change="onChange"
    />
    <input
      ref="files"
      class="visually-hidden"
      type="file"
      accept="image/*,application/pdf"
      multiple
      tabindex="-1"
      aria-hidden="true"
      data-testid="files-input"
      @change="onChange"
    />
  </div>
</template>

<style scoped>
.add-pages {
  display: grid;
  gap: 0.75rem;
}

.add-pages:not(.compact) .button {
  min-height: 60px;
  font-size: 1.15rem;
}

.add-pages.compact {
  grid-template-columns: 1fr 1fr;
}
</style>
