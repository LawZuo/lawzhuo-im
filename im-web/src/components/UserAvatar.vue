<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useAppStore } from '@/stores/app'

const props = withDefaults(defineProps<{
  name?: string
  id?: string
  src?: string
  size?: number
  online?: boolean
  group?: boolean
  rounded?: 'lg' | 'full'
}>(), {
  name: '',
  id: '',
  size: 40,
  rounded: 'lg'
})

const store = useAppStore()
const imageUrl = computed(() => {
  if (props.src !== undefined) return props.src
  if (props.group) {
    const group = store.groups.find((item) => String(item.id) === props.id)
    return group?.headImageThumb || group?.headImage || ''
  }
  const user = store.userInfo(props.id)
  return user?.headImageThumb || user?.headImage
    || store.friends.find((item) => String(item.id) === props.id)?.headImage
    || store.groupMembers.find((item) => String(item.userId) === props.id)?.headImage || ''
})
const failedImage = ref('')
watch(imageUrl, () => { failedImage.value = '' })

const palettes = [
  ['#5b8cff', '#8fb2ff'],
  ['#7c6cf0', '#a893ff'],
  ['#19a7a0', '#6fd6c9'],
  ['#f59f0b', '#ffca6b'],
  ['#ef5b7e', '#ff9db2'],
  ['#2c9c69', '#75d6a1'],
  ['#3b82f6', '#67a7ff']
]

const palette = computed(() => {
  const seed = [...(props.id || props.name || 'law')].reduce((sum, char) => sum + char.charCodeAt(0), 0)
  return palettes[seed % palettes.length]
})

const background = computed(() => `linear-gradient(135deg, ${palette.value[0]}, ${palette.value[1]})`)
const initial = computed(() => (props.name || '?').trim().slice(0, 1).toUpperCase())
const radiusClass = computed(() => props.rounded === 'full' ? 'rounded-full' : 'rounded-[14px]')
const fontSize = computed(() => `${Math.round(props.size * 0.4)}px`)
</script>

<template>
  <div class="relative inline-flex shrink-0" :style="{ width: `${size}px`, height: `${size}px` }">
    <div
      class="flex h-full w-full items-center justify-center font-semibold text-white shadow-sm"
      :class="radiusClass"
      :style="{ background, fontSize }"
    >
      <img
        v-if="imageUrl && failedImage !== imageUrl"
        :src="imageUrl"
        :alt="name || '头像'"
        class="h-full w-full object-cover"
        :class="radiusClass"
        @error="failedImage = imageUrl"
      >
      <span v-else-if="group" class="i-lucide-users-round" :style="{ fontSize: `${Math.round(size * 0.46)}px` }" />
      <span v-else>{{ initial }}</span>
    </div>
    <span
      v-if="online !== undefined && !group"
      class="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-panel"
      :class="online ? 'bg-emerald-500' : 'bg-slate-400'"
    />
  </div>
</template>
