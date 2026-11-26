<script setup lang="ts">
import { computed } from 'vue'
import {
  NConfigProvider,
  NDialogProvider,
  NGlobalStyle,
  NMessageProvider,
  darkTheme
} from 'naive-ui'
import { useAppStore } from '@/stores/app'

const store = useAppStore()

const themeOverrides = computed(() => {
  const color = store.brandColor
  return {
    common: {
      primaryColor: color,
      primaryColorHover: color,
      primaryColorPressed: color,
      primaryColorSuppl: color,
      borderRadius: '10px',
      fontSize: '14px'
    },
    Button: {
      fontWeight: '600'
    }
  }
})
</script>

<template>
  <n-config-provider
    :theme="store.dark ? darkTheme : null"
    :theme-overrides="themeOverrides"
    class="h-full"
  >
    <n-global-style />
    <n-message-provider placement="top-right">
      <n-dialog-provider>
        <router-view />
      </n-dialog-provider>
    </n-message-provider>
  </n-config-provider>
</template>
