<script setup lang="ts">
/** Small line icons, drawn on a 24px grid. Decorative: the text next to them says what they do. */
export type IconName =
  | 'camera'
  | 'folder'
  | 'sparkles'
  | 'lock'
  | 'type'
  | 'search'
  | 'download'
  | 'share'
  | 'printer'
  | 'sliders'
  | 'pencil'
  | 'trash'
  | 'rotate'
  | 'crop'
  | 'straighten'
  | 'ruler'
  | 'speaker'
  | 'stop'
  | 'close'
  | 'left'
  | 'right'
  | 'image'
  | 'book'

defineProps<{
  name: IconName
}>()
</script>

<template>
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="2"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <template v-if="name === 'camera'">
      <path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z" />
      <circle cx="12" cy="13" r="3.5" />
    </template>
    <template v-else-if="name === 'folder'">
      <path d="M3 7a1 1 0 0 1 1-1h5l2 2h9a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z" />
      <path d="M12 11v5M9.5 13.5 12 11l2.5 2.5" />
    </template>
    <template v-else-if="name === 'sparkles'">
      <path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z" />
      <path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z" />
    </template>
    <template v-else-if="name === 'lock'">
      <rect x="5" y="10" width="14" height="10" rx="2" />
      <path d="M8 10V7a4 4 0 0 1 8 0v3" />
    </template>
    <template v-else-if="name === 'type'">
      <path d="M4 7V5h16v2M12 5v14M9 19h6" />
    </template>
    <template v-else-if="name === 'search'">
      <circle cx="11" cy="11" r="6" />
      <path d="m20 20-4.5-4.5" />
    </template>
    <template v-else-if="name === 'download'">
      <path d="M12 4v11M7.5 10.5 12 15l4.5-4.5M5 19h14" />
    </template>
    <template v-else-if="name === 'share'">
      <circle cx="6" cy="12" r="2.5" />
      <circle cx="17" cy="6" r="2.5" />
      <circle cx="17" cy="18" r="2.5" />
      <path d="m8.2 10.8 6.6-3.6M8.2 13.2l6.6 3.6" />
    </template>
    <template v-else-if="name === 'printer'">
      <path
        d="M7 9V4h10v5M7 17H5a1 1 0 0 1-1-1v-6a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1h-2"
      />
      <rect x="7" y="14" width="10" height="6" rx="1" />
    </template>
    <template v-else-if="name === 'sliders'">
      <path d="M4 7h10M18 7h2M4 17h4M12 17h8" />
      <circle cx="16" cy="7" r="2" />
      <circle cx="10" cy="17" r="2" />
    </template>
    <template v-else-if="name === 'pencil'">
      <path d="M4 20l1-4L16 5l3 3L8 19z" />
      <path d="M14 7l3 3" />
    </template>
    <template v-else-if="name === 'trash'">
      <path d="M4 7h16M10 7V4h4v3M6 7l1 13h10l1-13" />
      <path d="M10 11v5M14 11v5" />
    </template>
    <template v-else-if="name === 'rotate'">
      <path d="M20 12a8 8 0 1 1-2.4-5.7" />
      <path d="M20 4v5h-5" />
    </template>
    <template v-else-if="name === 'crop'">
      <path d="M6 2v14a2 2 0 0 0 2 2h14" />
      <path d="M2 6h14a2 2 0 0 1 2 2v14" />
    </template>
    <template v-else-if="name === 'straighten'">
      <path d="M5 4l14 2-2 14-13-3z" />
      <circle cx="5" cy="4" r="1.5" />
      <circle cx="19" cy="6" r="1.5" />
      <circle cx="17" cy="20" r="1.5" />
      <circle cx="4" cy="17" r="1.5" />
    </template>
    <template v-else-if="name === 'ruler'">
      <rect x="2" y="9" width="20" height="6" rx="1" />
      <path d="M2 5h20M2 19h20" opacity="0.5" />
    </template>
    <template v-else-if="name === 'speaker'">
      <path d="M11 5 6 9H2v6h4l5 4z" />
      <path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14" />
    </template>
    <template v-else-if="name === 'stop'">
      <rect x="6" y="6" width="12" height="12" rx="2" />
    </template>
    <template v-else-if="name === 'close'">
      <path d="M6 6l12 12M18 6 6 18" />
    </template>
    <template v-else-if="name === 'left'">
      <path d="M19 12H5M11 6l-6 6 6 6" />
    </template>
    <template v-else-if="name === 'right'">
      <path d="M5 12h14M13 6l6 6-6 6" />
    </template>
    <template v-else-if="name === 'image'">
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <circle cx="9" cy="10" r="2" />
      <path d="m21 16-5-5-9 9" />
    </template>
    <template v-else-if="name === 'book'">
      <path d="M3 5c3-1 6-1 9 1 3-2 6-2 9-1v14c-3-1-6-1-9 1-3-2-6-2-9-1z" />
      <path d="M12 6v14" />
    </template>
  </svg>
</template>
