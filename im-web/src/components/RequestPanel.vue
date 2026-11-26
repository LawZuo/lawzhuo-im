<script setup lang="ts">
import { computed, ref } from 'vue'
import { NButton, NScrollbar, useMessage } from 'naive-ui'
import { useAppStore } from '@/stores/app'
import { formatListTime } from '@/utils/time'
import UserAvatar from './UserAvatar.vue'
import type { FriendRequestVO } from '@/types/api'

const store = useAppStore()
const message = useMessage()
const busyId = ref('')

const list = computed(() => [...store.requests].sort((a, b) => Number(b.applyTime || 0) - Number(a.applyTime || 0)))

function isIncoming(request: FriendRequestVO): boolean {
  return String(request.toUserId) === String(store.currentUser?.userId)
}

function personName(request: FriendRequestVO): string {
  const id = isIncoming(request) ? request.fromUserId : request.toUserId
  return store.friendName(String(id))
}

async function handle(request: FriendRequestVO, status: 1 | 2) {
  busyId.value = request.id
  try {
    await store.handleFriendRequest(String(request.fromUserId), status)
    message.success(status === 1 ? '已同意好友申请' : '已拒绝好友申请')
  } catch (error) {
    message.error(error instanceof Error ? error.message : '操作失败')
  } finally {
    busyId.value = ''
  }
}
</script>

<template>
  <div class="flex h-full flex-col bg-panel">
    <div class="px-4 pb-3 pt-5">
      <h1 class="m-0 text-[19px] font-semibold tracking-tight">好友申请</h1>
      <p class="m-0 mt-0.5 text-xs text-muted">{{ store.requests.length }} 条申请记录</p>
    </div>

    <n-scrollbar class="min-h-0 flex-1">
      <div v-if="list.length" class="space-y-2 px-3 pb-4">
        <div
          v-for="request in list"
          :key="request.id"
          class="rounded-xl border border-line px-3 py-3"
        >
          <div class="flex items-center gap-3">
            <UserAvatar :name="personName(request)" :id="personName(request)" :size="38" />
            <div class="min-w-0 flex-1">
              <div class="truncate text-sm font-medium">{{ personName(request) }}</div>
              <div class="mt-0.5 text-[11px] text-muted">
                {{ isIncoming(request) ? '申请添加你为好友' : '你发出的好友申请' }}
                · {{ formatListTime(Number(request.applyTime) || 0) }}
              </div>
            </div>
          </div>
          <p v-if="request.message" class="mb-3 mt-2 rounded-lg bg-soft px-3 py-2 text-xs text-muted">
            {{ request.message }}
          </p>
          <div v-else class="mt-2" />
          <div class="flex justify-end gap-2">
            <template v-if="isIncoming(request) && request.status === 0">
              <n-button size="tiny" :loading="busyId === request.id" @click="handle(request, 2)">拒绝</n-button>
              <n-button size="tiny" type="primary" :loading="busyId === request.id" @click="handle(request, 1)">同意</n-button>
            </template>
            <span v-else class="text-xs text-muted">等待验证</span>
          </div>
        </div>
      </div>
      <div v-else class="py-20 text-center text-sm text-muted">暂无好友申请</div>
    </n-scrollbar>
  </div>
</template>
