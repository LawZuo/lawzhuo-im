<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue'
import { NButton, NEmpty, NInput, NModal, NScrollbar, useMessage } from 'naive-ui'
import { api } from '@/api'
import { useAppStore } from '@/stores/app'
import UserAvatar from './UserAvatar.vue'
import type { FriendRequestVO, UserVO } from '@/types/api'
import { formatListTime } from '@/utils/time'

const store = useAppStore()
const message = useMessage()
const keyword = ref('')
const searching = ref(false)
const searched = ref(false)
const results = ref<UserVO[]>([])
const addTarget = ref<UserVO | null>(null)
const greeting = ref('你好，我是 LawIM 用户。')
const submitting = ref(false)
let timer: ReturnType<typeof setTimeout> | null = null

const friends = computed(() => store.friends)
const pendingRequests = computed(() => store.pendingIncomingRequests)
const activeRequest = ref<FriendRequestVO | null>(null)
const handlingRequest = ref(false)

const requestModalVisible = computed({
  get: () => activeRequest.value !== null,
  set: (value: boolean) => {
    if (!value) activeRequest.value = null
  }
})

function applicantName(fromUserId: string): string {
  return store.userInfo(fromUserId)?.nickName || store.friendName(fromUserId)
}

async function handleRequest(status: 1 | 2) {
  const request = activeRequest.value
  if (!request) return
  handlingRequest.value = true
  try {
    await store.handleFriendRequest(String(request.fromUserId), status)
    message.success(status === 1 ? '已同意好友申请' : '已拒绝好友申请')
    activeRequest.value = null
  } catch (error) {
    message.error(error instanceof Error ? error.message : '操作失败')
  } finally {
    handlingRequest.value = false
  }
}

const addModalVisible = computed({
  get: () => addTarget.value !== null,
  set: (value: boolean) => {
    if (!value) addTarget.value = null
  }
})

function isPending(userId: string): boolean {
  const selfId = String(store.currentUser?.id || '')
  return store.requests.some(
    (request) => String(request.fromUserId) === selfId
      && String(request.toUserId) === userId
      && request.status === 0
  )
}

function collect(list: UserVO[], target: UserVO[]) {
  const exists = new Set(target.map((item) => String(item.id)))
  for (const user of list || []) {
    if (!user?.id) continue
    const id = String(user.id)
    if (exists.has(id) || id === String(store.currentUser?.id || '')) continue
    exists.add(id)
    target.push(user)
  }
}

async function runSearch(term: string) {
  searching.value = true
  const found: UserVO[] = []
  const jobs: Promise<unknown>[] = []

  if (/^\d+$/.test(term)) {
    jobs.push(
      api.user.find(term).then((user) => user && collect([user], found)).catch(() => undefined)
    )
  }
  jobs.push(
    api.user.findByUsername(term).then((user) => user && collect([user], found)).catch(() => undefined),
    api.user.search(term).then((users) => collect(users, found)).catch(() => undefined)
  )

  try {
    await Promise.all(jobs)
    if (keyword.value.trim() !== term) return
    store.rememberUsers(found)
    results.value = found
    searched.value = true
  } finally {
    if (keyword.value.trim() === term) searching.value = false
  }
}

watch(keyword, (value) => {
  if (timer) clearTimeout(timer)
  const term = value.trim()
  results.value = []
  searched.value = false
  searching.value = false
  if (!term) return
  timer = setTimeout(() => void runSearch(term), 320)
})

onUnmounted(() => {
  if (timer) clearTimeout(timer)
})

function chatWith(user: UserVO) {
  store.openConversation(String(user.id))
}

async function addFriend() {
  const target = addTarget.value
  if (!target) return
  submitting.value = true
  try {
    await store.sendFriendRequest(String(target.id), greeting.value.trim() || undefined)
    message.success('好友申请已发送')
    addTarget.value = null
  } catch (error) {
    message.error(error instanceof Error ? error.message : '发送失败')
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <div class="flex h-full flex-col bg-panel">
    <div class="px-4 pb-3 pt-5">
      <div class="mb-4">
        <h1 class="m-0 text-[19px] font-semibold tracking-tight">通讯录</h1>
        <p class="m-0 mt-0.5 text-xs text-muted">{{ store.friends.length }} 位好友</p>
      </div>
      <n-input v-model:value="keyword" size="small" clearable placeholder="搜索账号 / 用户名 / 昵称">
        <template #prefix>
          <span class="i-lucide-search text-muted" />
        </template>
      </n-input>
    </div>

    <n-scrollbar class="min-h-0 flex-1">
      <template v-if="keyword.trim()">
        <div class="px-3 pb-4">
          <p class="px-1 pb-2 pt-1 text-[11px] font-semibold uppercase tracking-wide text-muted">
            {{ searching ? '正在搜索…' : `搜索结果 · ${results.length}` }}
          </p>

          <div v-if="results.length" class="space-y-2">
            <div v-for="user in results" :key="user.id" class="rounded-xl border border-line px-3 py-3">
              <div class="flex items-center gap-2.5">
                <UserAvatar
                  :name="user.nickName"
                  :id="user.id"
                  :online="store.isOnline(String(user.id))"
                  :size="38"
                />
                <div class="min-w-0 flex-1">
                  <div class="flex items-center gap-1.5">
                    <span class="truncate text-[13px] font-medium">{{ user.nickName }}</span>
                    <span v-if="store.isOnline(String(user.id))" class="shrink-0 text-[10px] text-emerald-500">在线</span>
                  </div>
                  <p class="m-0 mt-0.5 truncate text-[11px] text-muted">
                    账号 {{ user.userName ? `@${user.userName}` : '—' }} · ID {{ user.id }}
                  </p>
                  <p v-if="user.signature" class="m-0 mt-0.5 truncate text-[11px] text-muted">{{ user.signature }}</p>
                </div>
                <n-button
                  v-if="store.isFriend(String(user.id))"
                  size="tiny"
                  secondary
                  @click="chatWith(user)"
                >
                  发消息
                </n-button>
                <n-button
                  v-else-if="isPending(String(user.id))"
                  size="tiny"
                  disabled
                >
                  已申请
                </n-button>
                <n-button
                  v-else
                  size="tiny"
                  type="primary"
                  secondary
                  @click="addTarget = user"
                >
                  <span class="i-lucide-user-plus mr-0.5" />
                  添加好友
                </n-button>
              </div>
            </div>
          </div>

          <div v-else-if="searched && !searching" class="py-12">
            <n-empty description="未找到相关用户" size="small" />
          </div>
        </div>
      </template>

      <div v-else class="px-2 pb-4">
        <template v-if="pendingRequests.length">
          <p class="flex items-center gap-1.5 px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wide text-muted">
            好友申请
            <span class="rounded-full bg-rose-500 px-1.5 py-0.5 text-[10px] font-semibold leading-none text-white">
              {{ pendingRequests.length }}
            </span>
          </p>
          <button
            v-for="request in pendingRequests"
            :key="request.id"
            class="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2.5 text-left transition hover:bg-soft"
            @click="activeRequest = request"
          >
            <UserAvatar :name="applicantName(request.fromUserId)" :id="request.fromUserId" :size="36" />
            <div class="min-w-0 flex-1">
              <div class="truncate text-[13px] font-medium">{{ applicantName(request.fromUserId) }}</div>
              <p class="m-0 mt-0.5 truncate text-[11px] text-muted">
                {{ request.message || '申请添加你为好友' }}
              </p>
            </div>
            <span class="i-lucide-chevron-right shrink-0 text-muted" />
          </button>
          <div class="my-2 border-t border-line" />
        </template>

        <p class="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wide text-muted">
          我的好友
        </p>
        <button
          v-for="friend in friends"
          :key="friend.id"
          class="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2.5 text-left transition hover:bg-soft"
          @click="store.openConversation(friend.id)"
        >
          <UserAvatar :name="friend.nickName" :id="friend.id" :size="36" :online="store.isOnline(friend.id)" />
          <div class="min-w-0 flex-1">
            <div class="truncate text-[13px] font-medium">{{ friend.nickName }}</div>
            <div class="mt-0.5 text-[11px] text-muted">
              {{ store.isOnline(friend.id) ? '在线' : '离线' }}
              <span v-if="friend.isTop" class="ml-1 text-brand">· 置顶</span>
            </div>
          </div>
          <span class="i-lucide-chevron-right text-muted" />
        </button>
      </div>
    </n-scrollbar>

    <n-modal v-model:show="requestModalVisible" preset="card" class="w-[400px]">
      <template #header>
        <span>好友申请</span>
      </template>
      <div v-if="activeRequest" class="space-y-4">
        <div class="flex items-center gap-3 rounded-xl bg-soft px-3 py-3">
          <UserAvatar
            :name="applicantName(activeRequest.fromUserId)"
            :id="activeRequest.fromUserId"
            :size="40"
          />
          <div class="min-w-0">
            <p class="m-0 truncate text-sm font-medium">{{ applicantName(activeRequest.fromUserId) }}</p>
            <p class="m-0 mt-0.5 truncate text-[11px] text-muted">
              申请添加你为好友 · {{ formatListTime(Number(activeRequest.applyTime) || 0) }}
            </p>
          </div>
        </div>
        <p v-if="activeRequest.message" class="m-0 rounded-xl border border-line px-3 py-2.5 text-xs leading-6 text-muted">
          {{ activeRequest.message }}
        </p>
        <div class="flex justify-end gap-2">
          <n-button size="small" :loading="handlingRequest" @click="handleRequest(2)">拒绝</n-button>
          <n-button size="small" type="primary" :loading="handlingRequest" @click="handleRequest(1)">同意</n-button>
        </div>
      </div>
    </n-modal>

    <n-modal v-model:show="addModalVisible" preset="card" class="w-[400px]">
      <template #header>
        <div class="flex items-center gap-2">
          <span>添加好友</span>
          <span v-if="addTarget" class="text-xs font-normal text-muted">→ {{ addTarget.nickName }}</span>
        </div>
      </template>
      <div v-if="addTarget" class="space-y-4">
        <div class="flex items-center gap-3 rounded-xl bg-soft px-3 py-3">
          <UserAvatar :name="addTarget.nickName" :id="addTarget.id" :size="40" />
          <div class="min-w-0">
            <p class="m-0 truncate text-sm font-medium">{{ addTarget.nickName }}</p>
            <p class="m-0 mt-0.5 truncate text-[11px] text-muted">
              {{ addTarget.userName ? `@${addTarget.userName}` : `ID ${addTarget.id}` }}
            </p>
          </div>
        </div>
        <div>
          <label class="mb-1.5 block text-xs font-medium text-muted">申请留言</label>
          <n-input v-model:value="greeting" type="textarea" :rows="3" />
        </div>
        <div class="flex justify-end gap-2">
          <n-button size="small" @click="addTarget = null">取消</n-button>
          <n-button size="small" type="primary" :loading="submitting" @click="addFriend">发送申请</n-button>
        </div>
      </div>
    </n-modal>
  </div>
</template>
