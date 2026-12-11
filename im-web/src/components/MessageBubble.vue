<script setup lang="ts">
import { computed } from 'vue'
import type { ChatMessage } from '@/types/chat'
import { formatClock } from '@/utils/time'
import UserAvatar from './UserAvatar.vue'

const props = defineProps<{
  message: ChatMessage
  showSenderName?: boolean
  isOwner?: boolean
  showReceipt?: boolean
}>()

const emit = defineEmits<{ readedUsers: [message: ChatMessage] }>()

const outgoing = computed(() => props.message.direction === 'out')
const isTip = computed(() => props.message.renderAs === 'tip' || props.message.type >= 20)
const statusText = computed(() => {
  if (props.message.status === 2) return '发送失败'
  if (props.message.status === 0) return '发送中'
  if (props.message.status === 3) return '已读'
  return ''
})
</script>

<template>
  <div v-if="isTip" class="my-3 flex justify-center">
    <span class="rounded-full bg-soft px-3 py-1 text-[11px] text-muted">{{ message.content }}</span>
  </div>

  <div v-else class="flex items-start gap-2.5 py-2" :class="outgoing ? 'flex-row-reverse' : ''">
    <UserAvatar
      :name="message.senderName || message.senderId"
      :id="message.senderId"
      :size="34"
      rounded="full"
    />
    <div class="flex max-w-[72%] flex-col space-y-1" :class="outgoing ? 'items-end' : 'items-start'">
      <div class="flex items-center gap-2 text-[11px] text-muted" :class="outgoing ? 'flex-row-reverse' : ''">
        <span v-if="showSenderName && !outgoing" class="font-medium text-ink/80">{{ message.senderName }}</span>
        <span v-if="isOwner" class="rounded bg-brand-tint px-1.5 py-0.5 text-[10px] font-medium leading-none text-brand">群主</span>
        <span>{{ formatClock(message.sendTime) }}</span>
        <span v-if="outgoing && statusText" :class="message.status === 2 ? 'text-rose-500' : 'text-muted'">
          · {{ statusText }}
        </span>
      </div>

      <div
        class="rounded-2xl px-4 py-2.5 text-xs leading-relaxed shadow-sm"
        :class="
          outgoing
            ? 'message-bubble-out rounded-tr-sm'
            : 'message-bubble-in rounded-tl-sm border border-line/80 text-ink'
        "
      >
        <span class="whitespace-pre-wrap break-words">{{ message.content }}</span>
      </div>

      <button
        v-if="showReceipt && outgoing && message.receipt && message.status !== 0 && message.status !== 2"
        class="px-1 text-[11px] font-medium text-brand hover:underline"
        @click="emit('readedUsers', message)"
      >
        {{ message.receiptOk ? '全部已读' : `${message.readedCount ?? 0} 人已读` }}
      </button>
    </div>
  </div>
</template>
