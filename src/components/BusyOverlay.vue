<script setup lang="ts">
/** A spinner with a short message over content that is being updated. */
defineProps<{ label: string }>()
</script>

<template>
  <div class="busy-overlay no-print" role="status">
    <span class="spinner" aria-hidden="true"></span>
    <span class="label">{{ label }}</span>
  </div>
</template>

<style scoped>
.busy-overlay {
  position: absolute;
  inset: 0;
  z-index: 1;
  display: grid;
  place-content: center;
  justify-items: center;
  gap: 0.6rem;
  border-radius: inherit;
  background: rgb(255 255 255 / 55%);
  color: #3b2a5a;
  font-weight: 700;
  backdrop-filter: blur(1px);
}

.label {
  padding: 0.2rem 0.75rem;
  border-radius: 999px;
  background: rgb(255 255 255 / 85%);
}

.spinner {
  width: 2.5rem;
  height: 2.5rem;
  border: 0.3rem solid rgb(109 40 217 / 20%);
  border-top-color: #6d28d9;
  border-radius: 50%;
  animation: spin 0.8s linear infinite;
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}

@media (prefers-reduced-motion: reduce) {
  .spinner {
    animation-duration: 2.4s;
  }
}
</style>
