<script setup lang="ts">
import { computed } from 'vue'
import type { ChatMessage } from '@/types/chat'
import { formatClock } from '@/utils/time'
import UserAvatar from './UserAvatar.vue'

const props = defineProps<{
  message: ChatMessage
  showSenderName?: boolean
  isOwner?: boolean
}>()

const outgoing = computed(() => props.message.direction === 'out')
const isTip = computed(() => props.message.renderAs === 'tip' || props.message.type >= 20)
const statusIcon = computed(() => {
  if (props.message.status === 2) return 'i-lucide-circle-alert text-rose-500'
  if (props.message.status === 0) return 'i-lucide-loader-circle text-muted'
  return 'i-lucide-check-check text-brand'
})
</script>

<template>
  <div v-if="isTip" class="my-3 flex justify-center">
    <span class="rounded-full bg-soft px-3 py-1 text-xs text-muted">{{ message.content }}</span>
  </div>

  <div v-else class="flex gap-2.5 px-1 py-2" :class="outgoing ? 'flex-row-reverse' : ''">
    <UserAvatar
      :name="message.senderName || message.senderId"
      :id="message.senderId"
      :size="36"
    />
    <div class="flex max-w-[72%] flex-col" :class="outgoing ? 'items-end' : 'items-start'">
      <div v-if="showSenderName && !outgoing" class="mb-1 flex items-center gap-1.5 text-[11px] text-muted">
        <span>{{ message.senderName }}</span>
        <span v-if="isOwner" class="rounded bg-brand/10 px-1 py-0.5 text-[10px] leading-none text-brand">群主</span>
      </div>
      <div
        class="rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed shadow-bubble"
        :class="outgoing
          ? 'message-bubble-out rounded-tr-md'
          : 'message-bubble-in rounded-tl-md border border-line/70'"
      >
        <span class="whitespace-pre-wrap break-words">{{ message.content }}</span>
      </div>
      <div class="mt-1 flex items-center gap-1.5 px-1 text-[10px] text-muted">
        <span v-if="outgoing && isOwner" class="rounded bg-brand/10 px-1 py-0.5 text-[10px] leading-none text-brand">群主</span>
        <span>{{ formatClock(message.sendTime) }}</span>
        <span v-if="outgoing" :class="statusIcon" class="text-[12px]" />
      </div>
    </div>
  </div>
</template>
