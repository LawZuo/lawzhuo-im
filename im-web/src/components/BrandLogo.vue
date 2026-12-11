<script setup lang="ts">
withDefaults(defineProps<{
  size?: number
  variant?: 'solid' | 'glass' | 'bare'
  radius?: string
}>(), {
  size: 40,
  variant: 'solid',
  radius: '12px'
})
</script>

<template>
  <div
    class="inline-flex shrink-0 items-center justify-center"
    :style="{
      width: `${size}px`,
      height: `${size}px`,
      borderRadius: variant === 'bare' ? undefined : radius,
      background:
        variant === 'solid'
          ? 'linear-gradient(135deg, rgb(var(--brand-rgb)) 0%, #1d56e6 100%)'
          : variant === 'glass'
            ? 'rgba(255, 255, 255, 0.16)'
            : 'transparent',
      border: variant === 'glass' ? '1px solid rgba(255, 255, 255, 0.28)' : undefined,
      boxShadow: variant === 'solid' ? '0 10px 22px -6px rgb(var(--brand-rgb) / 0.48)' : undefined
    }"
  >
    <svg
      :style="{ width: `${Math.round(size * 0.78)}px`, height: `${Math.round(size * 0.78)}px` }"
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-label="Law Chat Logo"
    >
      <path
        d="M14.65 40.47 A23 19 0 1 1 23 45.49 C19.5 48.2 14.8 49.8 11.4 49.9 C10.3 49.9 9.8 48.7 10.5 47.9 C12.4 45.7 13.8 43.3 14.65 40.47 Z"
        fill="white"
      />
      <path
        d="M25.5 19V35.5H40"
        stroke="rgb(var(--brand-rgb))"
        stroke-width="6.5"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
    </svg>
  </div>
</template>
