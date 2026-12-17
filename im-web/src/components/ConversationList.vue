<script setup lang="ts">
import { computed, ref } from 'vue'
import { NButton, NCheckbox, NCheckboxGroup, NEmpty, NModal, NScrollbar, NTooltip, useMessage } from 'naive-ui'
import { useAppStore } from '@/stores/app'
import { formatListTime } from '@/utils/time'
import UserAvatar from './UserAvatar.vue'

const store = useAppStore()
const message = useMessage()
const keyword = ref('')
const showCreateGroup = ref(false)
const selectedFriends = ref<string[]>([])
const creating = ref(false)

const filtered = computed(() => {
  const key = keyword.value.trim().toLowerCase()
  return store.conversations.filter((conversation) => {
    if (!key) return true
    return conversation.name.toLowerCase().includes(key)
      || (conversation.lastMessage || '').toLowerCase().includes(key)
  })
})

const statusText = computed(() => ({
  online: '加密通道已连接',
  connecting: '正在连接…',
  offline: '连接已断开'
}[store.socketStatus]))

async function createGroup() {
  if (!selectedFriends.value.length) {
    message.warning('请至少选择一位好友')
    return
  }
  creating.value = true
  try {
    await store.createGroup([...selectedFriends.value])
    message.success('群聊已创建')
    showCreateGroup.value = false
    selectedFriends.value = []
  } catch (error) {
    message.error(error instanceof Error ? error.message : '创建群聊失败')
  } finally {
    creating.value = false
  }
}
</script>

<template>
  <div class="flex h-full flex-col bg-soft/60 dark:bg-slate-900/60">
    <!-- Top Header & Search (Flat Conversation List, No Categories) -->
    <div class="space-y-3 border-b border-line p-3.5">
      <div class="flex items-center justify-between">
        <div>
          <div class="flex items-center gap-2">
            <h1 class="m-0 text-sm font-semibold text-ink">消息</h1>
            <span
              v-if="store.useMock"
              class="rounded-full bg-brand-tint px-1.5 py-0.5 text-[10px] font-medium text-brand"
            >
              演示
            </span>
          </div>
          <p class="m-0 mt-0.5 flex items-center gap-1.5 text-[11px] text-muted">
            <span
              class="inline-block h-1.5 w-1.5 rounded-full"
              :class="
                store.socketStatus === 'online'
                  ? 'bg-emerald-500'
                  : store.socketStatus === 'connecting'
                    ? 'bg-amber-400'
                    : 'bg-slate-400'
              "
            />
            <span>{{ statusText }}</span>
          </p>
        </div>

        <n-tooltip trigger="hover">
          <template #trigger>
            <button
              class="flex h-7 w-7 items-center justify-center rounded-lg bg-brand text-white shadow-sm transition hover:opacity-90"
              title="发起新群聊"
              @click="showCreateGroup = true"
            >
              <span class="i-lucide-plus text-sm" />
            </button>
          </template>
          发起新群聊
        </n-tooltip>
      </div>

      <div class="relative">
        <span class="i-lucide-search pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-muted" />
        <input
          v-model="keyword"
          type="text"
          placeholder="搜索联系人、群聊或记录..."
          class="w-full rounded-xl border border-line bg-panel py-1.5 pl-8 pr-3 text-xs text-ink placeholder-muted outline-none transition focus:border-brand"
        >
      </div>
    </div>

    <!-- Flat Conversation List -->
    <n-scrollbar class="min-h-0 flex-1">
      <div v-if="filtered.length" class="space-y-1 p-2">
        <button
          v-for="conversation in filtered"
          :key="conversation.id"
          class="group flex w-full items-center gap-3 rounded-xl p-2.5 text-left transition"
          :class="
            store.activeId === conversation.id && store.activeTab === 'chats'
              ? 'bg-brand-tint'
              : 'hover:bg-slate-200/50 dark:hover:bg-slate-800/60'
          "
          @click="store.openConversation(conversation.id)"
        >
          <div class="relative shrink-0">
            <UserAvatar
              :name="conversation.name"
              :id="conversation.id"
              :group="conversation.kind === 'group'"
              :online="conversation.kind === 'private' ? store.isOnline(conversation.id) : undefined"
              :size="40"
            />
            <span
              v-if="conversation.unread > 0"
              class="absolute -right-1.5 -top-1.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1 text-[10px] font-semibold leading-none text-white shadow-sm ring-2 ring-panel"
              :class="conversation.dnd ? 'bg-slate-400 dark:bg-slate-600' : 'bg-rose-500'"
            >
              {{ conversation.unread > 99 ? '99+' : conversation.unread }}
            </span>
          </div>

          <div class="min-w-0 flex-1">
            <div class="flex items-center justify-between gap-1.5">
              <div class="flex min-w-0 items-center gap-1">
                <span class="truncate text-xs font-semibold text-ink">{{ conversation.name }}</span>
                <span v-if="conversation.pinned" class="i-lucide-pin shrink-0 text-[10px] text-brand" />
                <span v-if="conversation.dnd" class="i-lucide-bell-off shrink-0 text-[10px] text-muted" title="已开启免打扰" />
              </div>
              <span class="shrink-0 text-[11px] text-muted">{{ formatListTime(conversation.lastTime) }}</span>
            </div>
            <div class="mt-0.5 truncate text-xs text-muted">
              {{ conversation.lastMessage || '暂无消息' }}
            </div>
          </div>
        </button>
      </div>
      <n-empty v-else description="没有找到会话" class="py-16" />
    </n-scrollbar>

    <!-- Create Group Modal -->
    <n-modal v-model:show="showCreateGroup" preset="card" title="发起新群聊" class="w-[440px]">
      <p class="mb-3 mt-0 text-xs text-muted">选择要加入群聊的好友，群名称将自动生成。</p>
      <n-scrollbar style="max-height: 280px">
        <n-checkbox-group v-model:value="selectedFriends">
          <div class="space-y-1 pr-2">
            <n-checkbox
              v-for="friend in store.friends"
              :key="friend.id"
              :value="friend.id"
              class="flex w-full items-center py-1.5"
            >
              <div class="flex items-center gap-2.5">
                <UserAvatar :name="friend.nickName" :id="friend.id" :size="30" />
                <span class="text-xs font-medium">{{ friend.nickName }}</span>
              </div>
            </n-checkbox>
          </div>
        </n-checkbox-group>
      </n-scrollbar>
      <p v-if="!store.friends.length" class="py-6 text-center text-xs text-muted">暂无可选择的好友</p>
      <template #footer>
        <div class="flex justify-end gap-2">
          <n-button size="small" @click="showCreateGroup = false">取消</n-button>
          <n-button
            size="small"
            type="primary"
            :loading="creating"
            :disabled="!selectedFriends.length"
            @click="createGroup"
          >
            创建群聊 ({{ selectedFriends.length }})
          </n-button>
        </div>
      </template>
    </n-modal>
  </div>
</template>
