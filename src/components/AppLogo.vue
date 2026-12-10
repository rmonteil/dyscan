<template>
  <span class="logo">
    <svg class="mark" viewBox="0 0 48 48" aria-hidden="true">
      <rect x="2" y="2" width="44" height="44" rx="14" fill="#ff9b73" />
      <rect x="2" y="2" width="44" height="22" rx="14" fill="#ffc93c" />
      <rect x="2" y="16" width="44" height="12" fill="#ffc93c" />
      <rect x="11" y="13" width="26" height="24" rx="5" fill="#fff" />
      <rect x="15" y="18" width="18" height="3" rx="1.5" fill="#6d28d9" />
      <rect x="15" y="24" width="13" height="3" rx="1.5" fill="#2ec4a6" />
      <rect x="15" y="30" width="16" height="3" rx="1.5" fill="#c2410c" />
      <path d="M40 6l1.5 3.5L45 11l-3.5 1.5L40 16l-1.5-3.5L35 11l3.5-1.5z" fill="#fff" />
    </svg>
    <span class="word"><span class="dy">Dy</span>scan</span>
  </span>
</template>

<style scoped>
.logo {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
}

.mark {
  width: 2.5rem;
  height: 2.5rem;
  transition: transform 0.2s ease;
}

.word {
  font-size: 1.5rem;
  font-weight: 700;
  letter-spacing: -0.02em;
  color: var(--color-second);
}

.dy {
  color: var(--color-accent);
}
</style>
