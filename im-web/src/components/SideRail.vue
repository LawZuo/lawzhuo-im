<script setup lang="ts">
import { NTooltip } from 'naive-ui'
import { useAppStore } from '@/stores/app'
import UserAvatar from './UserAvatar.vue'
import type { AppTab } from '@/types/chat'

const store = useAppStore()

const items: Array<{ key: AppTab; icon: string; label: string }> = [
  { key: 'chats', icon: 'i-lucide-message-circle', label: '消息' },
  { key: 'contacts', icon: 'i-lucide-contact-round', label: '通讯录' },
  { key: 'groups', icon: 'i-lucide-users-round', label: '群聊' },
  { key: 'settings', icon: 'i-lucide-settings-2', label: '设置' }
]
</script>

<template>
  <aside class="flex h-full w-[72px] shrink-0 flex-col items-center border-r border-line bg-panel py-5">
    <div class="mb-7 flex h-11 w-11 items-center justify-center rounded-2xl bg-brand text-lg font-black text-white shadow-lg shadow-brand/25">
      L
    </div>

    <nav class="flex flex-1 flex-col items-center gap-2">
      <n-tooltip v-for="item in items" :key="item.key" trigger="hover" placement="right">
        <template #trigger>
          <button
            class="relative flex h-11 w-11 items-center justify-center rounded-xl text-xl transition-all duration-150"
            :class="store.activeTab === item.key
              ? 'bg-brand/10 text-brand'
              : 'text-muted hover:bg-soft hover:text-ink'"
            @click="store.activeTab = item.key"
          >
            <span :class="item.icon" />
            <span
              v-if="item.key === 'chats' && store.totalUnread > 0"
              class="absolute right-1 top-1 h-2 w-2 rounded-full bg-rose-500 ring-2 ring-panel"
            />
            <span
              v-if="item.key === 'contacts' && store.pendingIncomingRequests.length > 0"
              class="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-semibold leading-none text-white ring-2 ring-panel"
            >
              {{ store.pendingIncomingRequests.length > 99 ? '99+' : store.pendingIncomingRequests.length }}
            </span>
            <span
              v-if="store.activeTab === item.key"
              class="absolute -left-3 h-5 w-1 rounded-r-full bg-brand"
            />
          </button>
        </template>
        {{ item.label }}
      </n-tooltip>
    </nav>

    <div class="flex flex-col items-center gap-3">
      <n-tooltip trigger="hover" placement="right">
        <template #trigger>
          <button
            class="icon-btn h-10 w-10 text-lg text-muted"
            :class="store.dark ? 'text-amber-400' : ''"
            @click="store.toggleDark()"
          >
            <span :class="store.dark ? 'i-lucide-sun' : 'i-lucide-moon'" />
          </button>
        </template>
        {{ store.dark ? '切换浅色' : '切换暗黑' }}
      </n-tooltip>

      <button class="mt-1" @click="store.activeTab = 'settings'">
        <UserAvatar
          :name="store.currentUser?.nickName || '我'"
          :id="store.currentUser?.id"
          :size="38"
          rounded="full"
        />
      </button>
    </div>
  </aside>
</template>
