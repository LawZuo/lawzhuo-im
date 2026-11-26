<script setup lang="ts">
import { computed, ref } from 'vue'
import { NEmpty, NInput, NScrollbar, NTooltip } from 'naive-ui'
import { useAppStore } from '@/stores/app'
import { formatListTime } from '@/utils/time'
import UserAvatar from './UserAvatar.vue'

const store = useAppStore()
const keyword = ref('')
const onlyUnread = ref(false)

const filtered = computed(() => {
  const key = keyword.value.trim().toLowerCase()
  return store.conversations.filter((conversation) => {
    if (onlyUnread.value && conversation.unread === 0) return false
    if (!key) return true
    return conversation.name.toLowerCase().includes(key)
      || (conversation.lastMessage || '').toLowerCase().includes(key)
  })
})

const statusText = computed(() => ({
  online: '连接正常',
  connecting: '连接中…',
  offline: '连接已断开'
}[store.socketStatus]))
</script>

<template>
  <div class="flex h-full flex-col bg-panel">
    <div class="px-4 pb-3 pt-5">
      <div class="mb-4 flex items-center justify-between">
        <div>
          <h1 class="m-0 text-[19px] font-semibold tracking-tight">消息</h1>
          <p class="m-0 mt-0.5 text-xs text-muted">
            <span
              class="mr-1.5 inline-block h-1.5 w-1.5 rounded-full"
              :class="store.socketStatus === 'online' ? 'bg-emerald-500' : store.socketStatus === 'connecting' ? 'bg-amber-400' : 'bg-slate-400'"
            />
            {{ statusText }}
            <span v-if="store.useMock" class="ml-1.5 rounded bg-brand/10 px-1.5 py-0.5 text-[10px] text-brand">演示模式</span>
          </p>
        </div>
        <n-tooltip trigger="hover">
          <template #trigger>
            <button class="icon-btn flex h-9 w-9 items-center justify-center text-lg text-muted">
              <span class="i-lucide-square-pen" />
            </button>
          </template>
          发起会话
        </n-tooltip>
      </div>

      <n-input v-model:value="keyword" size="small" clearable placeholder="搜索会话">
        <template #prefix>
          <span class="i-lucide-search text-muted" />
        </template>
      </n-input>

      <div class="mt-3 flex gap-1 rounded-lg bg-soft p-1">
        <button
          class="flex-1 rounded-md py-1.5 text-xs font-medium transition"
          :class="!onlyUnread ? 'bg-panel text-ink shadow-sm' : 'text-muted hover:text-ink'"
          @click="onlyUnread = false"
        >
          全部
        </button>
        <button
          class="flex-1 rounded-md py-1.5 text-xs font-medium transition"
          :class="onlyUnread ? 'bg-panel text-ink shadow-sm' : 'text-muted hover:text-ink'"
          @click="onlyUnread = true"
        >
          未读
          <span v-if="store.totalUnread" class="ml-1 text-brand">{{ store.totalUnread }}</span>
        </button>
      </div>
    </div>

    <n-scrollbar class="min-h-0 flex-1">
      <div v-if="filtered.length" class="px-2 pb-4">
        <button
          v-for="conversation in filtered"
          :key="conversation.id"
          class="group flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2.5 text-left transition-colors"
          :class="store.activeId === conversation.id && store.activeTab === 'chats'
            ? 'bg-brand/10'
            : 'hover:bg-soft'"
          @click="store.openConversation(conversation.id)"
        >
          <UserAvatar
            :name="conversation.name"
            :id="conversation.id"
            :group="conversation.kind === 'group'"
            :online="conversation.kind === 'private' ? store.isOnline(conversation.id) : undefined"
            :size="40"
          />
          <div class="min-w-0 flex-1">
            <div class="flex items-baseline justify-between gap-2">
              <span class="truncate text-sm font-semibold">{{ conversation.name }}</span>
              <span class="shrink-0 text-[11px] text-muted">{{ formatListTime(conversation.lastTime) }}</span>
            </div>
            <div class="mt-1 flex items-center justify-between gap-2">
              <span class="truncate text-xs text-muted">{{ conversation.lastMessage || '暂无消息' }}</span>
              <span
                v-if="conversation.unread"
                class="flex h-[18px] min-w-[18px] shrink-0 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-semibold text-white"
              >
                {{ conversation.unread > 99 ? '99+' : conversation.unread }}
              </span>
            </div>
          </div>
        </button>
      </div>
      <n-empty v-else description="没有找到会话" class="py-16" />
    </n-scrollbar>
  </div>
</template>
