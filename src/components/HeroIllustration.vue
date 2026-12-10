<template>
  <svg class="hero" viewBox="0 0 320 200" aria-hidden="true">
    <!-- Sun and clouds -->
    <circle cx="262" cy="46" r="26" fill="#ffc93c" />
    <ellipse cx="60" cy="40" rx="30" ry="12" fill="#5ab0ff" opacity="0.25" />
    <ellipse cx="282" cy="150" rx="26" ry="10" fill="#2ec4a6" opacity="0.25" />
    <!-- Tangled page -->
    <g transform="rotate(-8 90 110)">
      <rect
        x="40"
        y="50"
        width="100"
        height="125"
        rx="10"
        fill="#fff"
        stroke="#eadfcc"
        stroke-width="3"
      />
      <text x="54" y="84" font-family="serif" font-size="15" fill="#9a93ad">bdpq</text>
      <text x="62" y="106" font-family="serif" font-size="13" fill="#9a93ad">qdbp</text>
      <text x="52" y="128" font-family="serif" font-size="14" fill="#9a93ad">pbqd</text>
      <text x="66" y="150" font-family="serif" font-size="12" fill="#9a93ad">dqpb</text>
    </g>
    <!-- Magic arrow -->
    <path
      d="M150 104c14-16 30-16 44 0"
      fill="none"
      stroke="#6d28d9"
      stroke-width="4"
      stroke-linecap="round"
    />
    <path
      d="M188 92l8 12-14 3"
      fill="none"
      stroke="#6d28d9"
      stroke-width="4"
      stroke-linecap="round"
      stroke-linejoin="round"
    />
    <path d="M168 74l3 7 7 3-7 3-3 7-3-7-7-3 7-3z" fill="#ff7aa2" />
    <!-- Happy page -->
    <g transform="rotate(5 250 115)">
      <rect
        x="202"
        y="56"
        width="100"
        height="125"
        rx="10"
        fill="#fff"
        stroke="#ff9b73"
        stroke-width="3"
      />
      <rect x="216" y="74" width="62" height="9" rx="4.5" fill="#6d28d9" />
      <rect x="216" y="92" width="72" height="7" rx="3.5" fill="#2ec4a6" />
      <rect x="216" y="106" width="56" height="7" rx="3.5" fill="#2ec4a6" />
      <rect x="216" y="120" width="66" height="7" rx="3.5" fill="#5ab0ff" />
      <circle cx="238" cy="152" r="3.5" fill="#2a2340" />
      <circle cx="266" cy="152" r="3.5" fill="#2a2340" />
      <path
        d="M242 162c6 6 14 6 20 0"
        fill="none"
        stroke="#2a2340"
        stroke-width="3"
        stroke-linecap="round"
      />
      <circle cx="230" cy="162" r="5" fill="#ff7aa2" opacity="0.5" />
      <circle cx="274" cy="162" r="5" fill="#ff7aa2" opacity="0.5" />
    </g>
    <path d="M300 20l2.5 6 6 2.5-6 2.5-2.5 6-2.5-6-6-2.5 6-2.5z" fill="#ff9b73" />
    <path d="M24 150l2 5 5 2-5 2-2 5-2-5-5-2 5-2z" fill="#6d28d9" opacity="0.6" />
  </svg>
</template>

<style scoped>
.hero {
  display: block;
  width: 100%;
  max-width: 26rem;
  height: auto;
  margin: 0 auto;
}
</style>
