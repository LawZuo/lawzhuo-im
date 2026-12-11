<script setup lang="ts">
import BrandLogo from './BrandLogo.vue'

withDefaults(defineProps<{
  size?: number
}>(), {
  size: 184
})
</script>

<template>
  <div
    class="relative mx-auto flex items-center justify-center rounded-3xl border-2 border-[#eef4ff] bg-[#f8fbff] p-4 shadow-sm dark:border-slate-700 dark:bg-slate-800/80"
    :style="{ width: `${size}px`, height: `${size}px` }"
  >
    <svg viewBox="0 0 100 100" class="h-full w-full">
      <rect x="4" y="4" width="26" height="26" rx="5" fill="none" stroke="rgb(var(--brand-rgb))" stroke-width="6" />
      <rect x="12" y="12" width="10" height="10" rx="2" fill="rgb(var(--brand-rgb))" />
      <rect x="70" y="4" width="26" height="26" rx="5" fill="none" stroke="rgb(var(--brand-rgb))" stroke-width="6" />
      <rect x="78" y="12" width="10" height="10" rx="2" fill="rgb(var(--brand-rgb))" />
      <rect x="4" y="70" width="26" height="26" rx="5" fill="none" stroke="rgb(var(--brand-rgb))" stroke-width="6" />
      <rect x="12" y="78" width="10" height="10" rx="2" fill="rgb(var(--brand-rgb))" />
      <rect x="38" y="8" width="8" height="8" rx="2" fill="#1e3a8a" />
      <rect x="52" y="8" width="8" height="8" rx="2" fill="rgb(var(--brand-rgb))" />
      <rect x="38" y="22" width="8" height="8" rx="2" fill="rgb(var(--brand-rgb))" />
      <rect x="8" y="38" width="8" height="8" rx="2" fill="#1e3a8a" />
      <rect x="22" y="48" width="8" height="8" rx="2" fill="rgb(var(--brand-rgb))" />
      <rect x="70" y="38" width="8" height="8" rx="2" fill="#1e3a8a" />
      <rect x="84" y="48" width="8" height="8" rx="2" fill="rgb(var(--brand-rgb))" />
      <rect x="40" y="68" width="8" height="8" rx="2" fill="rgb(var(--brand-rgb))" />
      <rect x="54" y="78" width="8" height="8" rx="2" fill="#1e3a8a" />
      <rect x="70" y="70" width="10" height="10" rx="2" fill="rgb(var(--brand-rgb))" />
      <rect x="84" y="84" width="10" height="10" rx="2" fill="#1e3a8a" />
    </svg>
    <div class="absolute">
      <BrandLogo :size="38" radius="11px" />
    </div>
  </div>
</template>
