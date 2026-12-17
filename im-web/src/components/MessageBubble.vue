<script setup lang="ts">
import { computed, ref } from 'vue'
import { NModal } from 'naive-ui'
import type { ChatMessage } from '@/types/chat'
import { formatFileSize, getFileExtension, MESSAGE_TYPE, parseFileContent, parseImageContent } from '@/utils/message'
import { formatClock } from '@/utils/time'
import UserAvatar from './UserAvatar.vue'

const props = defineProps<{
  message: ChatMessage
  showSenderName?: boolean
  isOwner?: boolean
  showReceipt?: boolean
}>()

const emit = defineEmits<{ readedUsers: [message: ChatMessage] }>()

const previewVisible = ref(false)

const outgoing = computed(() => props.message.direction === 'out')
const isTip = computed(() => props.message.renderAs === 'tip' || props.message.type >= 20)
const imageContent = computed(() =>
  props.message.type === MESSAGE_TYPE.IMAGE ? parseImageContent(props.message.content) : null
)
const fileContent = computed(() =>
  props.message.type === MESSAGE_TYPE.FILE ? parseFileContent(props.message.content) : null
)

const statusText = computed(() => {
  if (props.message.status === 2) return '发送失败'
  if (props.message.status === 0) return '发送中'
  if (props.message.status === 3) return '已读'
  return ''
})

function openUrl(url: string) {
  if (!url) return
  window.open(url, '_blank', 'noopener,noreferrer')
}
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

      <!-- Image Message -->
      <button
        v-if="imageContent"
        type="button"
        class="group relative overflow-hidden rounded-2xl border border-line/80 bg-panel p-0 shadow-sm transition hover:opacity-95"
        :class="outgoing ? 'rounded-tr-sm' : 'rounded-tl-sm'"
        title="点击查看大图"
        @click="previewVisible = true"
      >
        <img
          :src="imageContent.thumbUrl || imageContent.originUrl"
          alt="聊天图片"
          loading="lazy"
          class="block max-h-[260px] max-w-[260px] min-h-[60px] min-w-[60px] object-cover"
        >
        <span class="pointer-events-none absolute bottom-1.5 right-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-black/45 text-white opacity-0 transition group-hover:opacity-100">
          <span class="i-lucide-zoom-in text-xs" />
        </span>
      </button>

      <!-- File Message -->
      <button
        v-else-if="fileContent"
        type="button"
        class="flex min-w-[220px] max-w-[300px] items-center gap-3 rounded-2xl border border-line/80 bg-panel px-3.5 py-3 text-left shadow-sm transition hover:border-brand/50 hover:bg-soft/60"
        :class="outgoing ? 'rounded-tr-sm' : 'rounded-tl-sm'"
        :title="`点击打开 ${fileContent.name}`"
        @click="openUrl(fileContent.url)"
      >
        <div class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-tint text-[11px] font-bold text-brand">
          {{ getFileExtension(fileContent.name) }}
        </div>
        <div class="min-w-0 flex-1">
          <div class="truncate text-xs font-semibold text-ink">{{ fileContent.name }}</div>
          <div class="mt-0.5 flex items-center gap-1.5 text-[11px] text-muted">
            <span v-if="fileContent.size != null">{{ formatFileSize(fileContent.size) }}</span>
            <span>· 点击打开</span>
          </div>
        </div>
        <span class="i-lucide-external-link shrink-0 text-sm text-muted" />
      </button>

      <!-- Text Message -->
      <div
        v-else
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

    <!-- Image Preview Lightbox -->
    <n-modal v-if="imageContent" v-model:show="previewVisible" :bordered="false" class="max-w-[92vw]">
      <div class="flex flex-col items-center gap-3 rounded-2xl bg-panel p-4 shadow-2xl">
        <img
          :src="imageContent.originUrl || imageContent.thumbUrl"
          alt="图片预览"
          class="max-h-[78vh] max-w-[85vw] rounded-xl object-contain"
        >
        <div class="flex w-full items-center justify-between gap-4 text-xs">
          <span class="text-muted">
            {{ imageContent.width && imageContent.height ? `${imageContent.width} × ${imageContent.height}` : '原图预览' }}
          </span>
          <div class="flex items-center gap-2">
            <button
              type="button"
              class="rounded-xl bg-brand-tint px-3 py-1.5 font-medium text-brand transition hover:opacity-90"
              @click="openUrl(imageContent.originUrl || imageContent.thumbUrl || '')"
            >
              新窗口打开原图
            </button>
            <button
              type="button"
              class="rounded-xl bg-soft px-3 py-1.5 font-medium text-ink transition hover:opacity-90"
              @click="previewVisible = false"
            >
              关闭
            </button>
          </div>
        </div>
      </div>
    </n-modal>
  </div>
</template>
