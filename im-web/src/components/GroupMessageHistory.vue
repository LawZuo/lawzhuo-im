<script setup lang="ts">
import { ref, watch } from 'vue'
import { NButton, NEmpty, NModal, NScrollbar } from 'naive-ui'
import { useAppStore } from '@/stores/app'
import type { ChatMessage } from '@/types/chat'
import MessageBubble from './MessageBubble.vue'

const props = defineProps<{ show: boolean; groupId: string }>()
const emit = defineEmits<{
  'update:show': [value: boolean]
  readedUsers: [message: ChatMessage]
}>()
const store = useAppStore()
const items = ref<ChatMessage[]>([])
const loading = ref(false)
const error = ref('')
const finished = ref(false)
let cursor = '0'
let requestVersion = 0

async function loadMore() {
  if (loading.value || finished.value || !props.groupId) return
  const version = requestVersion
  loading.value = true
  error.value = ''
  try {
    // 服务端按序号升序返回最多 100 条，使用正数上界兼容当前 between 查询。
    const page = await store.loadGroupHistory({
      groupId: props.groupId, minSeqNo: String(BigInt(cursor) + 1n), maxSeqNo: '9223372036854775807'
    })
    if (version !== requestVersion) return
    const seen = new Set(items.value.map((item) => item.id))
    items.value.push(...page.filter((item) => !seen.has(item.id)))
    const next = page.reduce((max, item) => item.seqNo && BigInt(item.seqNo) > BigInt(max) ? item.seqNo : max, cursor)
    finished.value = page.length < 100 || next === cursor
    cursor = next
  } catch (cause) {
    if (version === requestVersion) error.value = cause instanceof Error ? cause.message : '历史消息加载失败'
  } finally {
    if (version === requestVersion) loading.value = false
  }
}

watch(() => [props.show, props.groupId], () => {
  requestVersion += 1
  items.value = []
  loading.value = false
  error.value = ''
  finished.value = false
  cursor = '0'
  if (props.show) void loadMore()
}, { immediate: true })
</script>

<template>
  <n-modal :show="show" preset="card" title="群聊历史消息" class="w-[720px] max-w-[95vw]" @update:show="emit('update:show', $event)">
    <p class="mt-0 text-xs text-muted">按时间从早到晚展示可查询的聊天记录。</p>
    <n-scrollbar style="max-height: 60vh">
      <MessageBubble v-for="item in items" :key="item.id" :message="item" show-sender-name show-receipt @readed-users="emit('readedUsers', $event)" />
      <n-empty v-if="!loading && !error && !items.length" class="py-6" description="暂无历史消息" />
    </n-scrollbar>
    <p v-if="error" class="text-xs text-rose-500" role="alert">{{ error }}</p>
    <div class="mt-4 text-center">
      <n-button v-if="!finished || error" size="small" :loading="loading" :disabled="loading" @click="loadMore">{{ error ? '重试' : '加载更多' }}</n-button>
      <span v-else-if="items.length" class="text-xs text-muted">已加载全部可查询记录</span>
    </div>
  </n-modal>
</template>
