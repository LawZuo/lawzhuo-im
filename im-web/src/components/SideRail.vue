<script setup lang="ts">
import { NTooltip } from 'naive-ui'
import { useAppStore } from '@/stores/app'
import BrandLogo from './BrandLogo.vue'
import UserAvatar from './UserAvatar.vue'
import type { AppTab } from '@/types/chat'

const store = useAppStore()

const items: Array<{ key: AppTab; icon: string; label: string }> = [
  { key: 'chats', icon: 'i-lucide-message-circle', label: '消息' },
  { key: 'contacts', icon: 'i-lucide-users', label: '好友与群聊' },
  { key: 'settings', icon: 'i-lucide-user', label: '我的与设置' }
]

</script>

<template>
  <aside
    class="bg-rail flex h-full w-16 shrink-0 flex-col items-center justify-between py-4 transition-colors"
    :class="store.dark ? 'border-r border-slate-800' : ''"
  >
    <div class="flex flex-col items-center gap-4">
      <BrandLogo
        :size="40"
        :variant="store.dark ? 'solid' : 'glass'"
        radius="12px"
      />
      <div class="h-px w-7" :class="store.dark ? 'bg-slate-800' : 'bg-white/25'" />

      <nav class="flex flex-col items-center gap-2.5">
        <n-tooltip v-for="item in items" :key="item.key" trigger="hover" placement="right">
          <template #trigger>
            <button
              class="relative flex h-10 w-10 items-center justify-center rounded-xl text-lg transition-all duration-150"
              :class="
                store.activeTab === item.key || (item.key === 'contacts' && store.activeTab === 'groups')
                  ? store.dark
                    ? 'bg-brand text-white shadow-md shadow-brand/30'
                    : 'bg-white text-brand shadow-md'
                  : store.dark
                    ? 'text-slate-400 hover:bg-slate-800 hover:text-slate-100'
                    : 'text-blue-100 hover:bg-white/15 hover:text-white'
              "
              @click="store.activeTab = item.key"
            >
              <span :class="item.icon" />

              <!-- Unread messages badge -->
              <span
                v-if="item.key === 'chats' && store.totalUnread > 0"
                class="absolute -right-1 -top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-semibold leading-none text-white shadow-sm"
              >
                {{ store.totalUnread > 99 ? '99+' : store.totalUnread }}
              </span>

              <!-- Pending friend requests badge -->
              <span
                v-if="item.key === 'contacts' && store.pendingIncomingRequests.length > 0"
                class="absolute -right-1 -top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-semibold leading-none text-white shadow-sm"
              >
                {{ store.pendingIncomingRequests.length > 99 ? '99+' : store.pendingIncomingRequests.length }}
              </span>
            </button>
          </template>
          {{ item.label }}
        </n-tooltip>
      </nav>
    </div>

    <div class="flex flex-col items-center gap-3">
      <n-tooltip trigger="hover" placement="right">
        <template #trigger>
          <button
            class="flex h-9 w-9 items-center justify-center rounded-xl text-base transition"
            :class="store.dark ? 'text-amber-400 hover:bg-slate-800' : 'text-blue-100 hover:bg-white/15 hover:text-white'"
            @click="store.toggleDark()"
          >
            <span :class="store.dark ? 'i-lucide-sun' : 'i-lucide-moon'" />
          </button>
        </template>
        {{ store.dark ? '切换浅色模式' : '切换深色模式' }}
      </n-tooltip>

      <n-tooltip trigger="hover" placement="right">
        <template #trigger>
          <button class="relative" aria-label="我的与设置" @click="store.activeTab = 'settings'">
            <UserAvatar :name="store.currentUser?.nickName" :id="store.currentUser?.id" :size="40" rounded="full" />
            <span
              class="absolute bottom-0 right-0 h-3 w-3 rounded-full ring-2"
              :class="[
                store.selfOnline ? 'bg-emerald-400' : 'bg-slate-400',
                store.dark ? 'ring-[#0b1120]' : 'ring-brand'
              ]"
            />
          </button>
        </template>
        {{ store.currentUser?.nickName || '我的' }}
      </n-tooltip>
    </div>
  </aside>
</template>
