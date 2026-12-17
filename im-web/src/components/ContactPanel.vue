<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue'
import { NButton, NCheckbox, NCheckboxGroup, NEmpty, NInput, NModal, NPopconfirm, NScrollbar, NSwitch, useMessage } from 'naive-ui'
import { api } from '@/api'
import { useAppStore } from '@/stores/app'
import type { FriendVO, UserVO } from '@/types/api'
import { formatListTime } from '@/utils/time'
import UserAvatar from './UserAvatar.vue'

const store = useAppStore()
const message = useMessage()

// Left directory selection: 'requests' | 'groups' | friendId
const activeView = ref<string>('requests')
const localFilter = ref('')

// Add-friend search modal
const showAddModal = ref(false)
const searchKeyword = ref('')
const searching = ref(false)
const searched = ref(false)
const searchResults = ref<UserVO[]>([])
const addTarget = ref<UserVO | null>(null)
const greeting = ref('你好，我是 Law Chat 用户。')
const submittingAdd = ref(false)
let searchTimer: ReturnType<typeof setTimeout> | null = null

// Create group modal
const showCreateGroup = ref(false)
const selectedGroupFriends = ref<string[]>([])
const creatingGroup = ref(false)

// Handling friend request
const handlingFromId = ref('')

const pendingRequests = computed(() => store.pendingIncomingRequests)

const filteredFriends = computed(() => {
  const q = localFilter.value.trim().toLowerCase()
  return store.friends
    .filter((f) => !q || f.nickName.toLowerCase().includes(q) || String(f.id).includes(q))
    .sort((a, b) => a.nickName.localeCompare(b.nickName, 'zh-CN'))
})

const selectedFriend = computed<FriendVO | null>(() => {
  if (activeView.value === 'requests' || activeView.value === 'groups') return null
  return store.friends.find((f) => String(f.id) === activeView.value) || null
})

const selectedFriendInfo = computed<UserVO | null>(() => {
  if (!selectedFriend.value) return null
  return store.userInfo(String(selectedFriend.value.id))
})

watch(
  () => store.friends.length,
  () => {
    if (activeView.value === 'requests' && pendingRequests.value.length === 0 && store.friends.length > 0) {
      activeView.value = String(store.friends[0].id)
    }
  },
  { immediate: true }
)

function applicantName(fromUserId: string): string {
  return store.userInfo(fromUserId)?.nickName || store.friendName(fromUserId)
}

async function handleRequest(fromUserId: string, status: 1 | 2) {
  handlingFromId.value = fromUserId
  try {
    await store.handleFriendRequest(String(fromUserId), status)
    message.success(status === 1 ? '已同意好友申请' : '已忽略好友申请')
  } catch (error) {
    message.error(error instanceof Error ? error.message : '操作失败')
  } finally {
    handlingFromId.value = ''
  }
}

function isPending(userId: string): boolean {
  const selfId = String(store.currentUser?.id || '')
  return store.requests.some(
    (req) => String(req.fromUserId) === selfId && String(req.toUserId) === userId && req.status === 0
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

async function runRemoteSearch(term: string) {
  searching.value = true
  const found: UserVO[] = []
  const jobs: Promise<unknown>[] = []
  if (/^\d+$/.test(term)) {
    jobs.push(api.user.find(term).then((u) => u && collect([u], found)).catch(() => undefined))
  }
  jobs.push(api.user.findByUsername(term).then((u) => u && collect([u], found)).catch(() => undefined))
  try {
    await Promise.all(jobs)
    if (searchKeyword.value.trim() !== term) return
    store.rememberUsers(found)
    searchResults.value = found
    searched.value = true
  } finally {
    if (searchKeyword.value.trim() === term) searching.value = false
  }
}

watch(searchKeyword, (val) => {
  if (searchTimer) clearTimeout(searchTimer)
  const term = val.trim()
  searchResults.value = []
  searched.value = false
  searching.value = false
  if (!term) return
  searchTimer = setTimeout(() => void runRemoteSearch(term), 300)
})

onUnmounted(() => {
  if (searchTimer) clearTimeout(searchTimer)
})

async function submitAddFriend() {
  const target = addTarget.value
  if (!target) return
  submittingAdd.value = true
  try {
    await store.sendFriendRequest(String(target.id), greeting.value.trim() || undefined)
    message.success('好友申请已发送')
    addTarget.value = null
    showAddModal.value = false
  } catch (error) {
    message.error(error instanceof Error ? error.message : '发送失败')
  } finally {
    submittingAdd.value = false
  }
}

async function createGroup() {
  if (!selectedGroupFriends.value.length) {
    message.warning('请至少选择一位好友')
    return
  }
  creatingGroup.value = true
  try {
    await store.createGroup([...selectedGroupFriends.value])
    message.success('群聊已创建')
    showCreateGroup.value = false
    selectedGroupFriends.value = []
  } catch (error) {
    message.error(error instanceof Error ? error.message : '创建失败')
  } finally {
    creatingGroup.value = false
  }
}

const updatingTop = ref(false)
const updatingDnd = ref(false)
const deletingFriend = ref(false)

async function toggleFriendTop(val: boolean) {
  const friend = selectedFriend.value
  if (!friend || updatingTop.value) return
  updatingTop.value = true
  try {
    await store.setFriendTop(friend.id, val)
    message.success(val ? '已置顶该好友会话' : '已取消会话置顶')
  } catch (error) {
    message.error(error instanceof Error ? error.message : '操作失败')
  } finally {
    updatingTop.value = false
  }
}

async function toggleFriendDnd(val: boolean) {
  const friend = selectedFriend.value
  if (!friend || updatingDnd.value) return
  updatingDnd.value = true
  try {
    await store.setFriendDnd(friend.id, val)
    message.success(val ? '已开启消息免打扰' : '已关闭消息免打扰')
  } catch (error) {
    message.error(error instanceof Error ? error.message : '操作失败')
  } finally {
    updatingDnd.value = false
  }
}

async function confirmDeleteFriend() {
  const friend = selectedFriend.value
  if (!friend || deletingFriend.value) return
  deletingFriend.value = true
  try {
    await store.deleteFriend(friend.id)
    message.success(`已解除与 ${friend.nickName} 的好友关系`)
    activeView.value = store.friends.length ? String(store.friends[0].id) : 'requests'
  } catch (error) {
    message.error(error instanceof Error ? error.message : '删除好友失败')
  } finally {
    deletingFriend.value = false
  }
}

function notReady(name: string) {
  message.info(`${name}功能将在后续版本开放`)
}
</script>

<template>
  <div class="flex h-full min-w-0 flex-1 bg-panel">
    <!-- Left Column: Friends Directory -->
    <aside class="flex h-full w-72 shrink-0 flex-col border-r border-line bg-soft/60 dark:bg-slate-900/60">
      <div class="space-y-3 border-b border-line p-3.5">
        <div class="flex items-center justify-between">
          <div>
            <h1 class="m-0 text-sm font-semibold text-ink">好友</h1>
            <p class="m-0 mt-0.5 text-[11px] text-muted">
              共 {{ store.friends.length }} 位好友 · {{ store.friends.filter((f) => store.isOnline(f.id)).length }} 位在线
            </p>
          </div>
          <button
            class="flex items-center gap-1 rounded-lg bg-brand px-2.5 py-1 text-xs font-medium text-white shadow-sm transition hover:opacity-95"
            @click="showAddModal = true"
          >
            <span>+ 添加好友</span>
          </button>
        </div>

        <div class="relative">
          <span class="i-lucide-search pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-muted" />
          <input
            v-model="localFilter"
            type="text"
            placeholder="搜索好友昵称、ID..."
            class="w-full rounded-xl border border-line bg-panel py-1.5 pl-8 pr-3 text-xs text-ink placeholder-muted outline-none transition focus:border-brand"
          >
        </div>
      </div>

      <n-scrollbar class="min-h-0 flex-1">
        <div class="space-y-3 p-2">
          <!-- Special Entries: New Friends & My Groups -->
          <div class="space-y-1">
            <button
              class="flex w-full items-center gap-3 rounded-xl p-2.5 text-left transition"
              :class="activeView === 'requests' ? 'bg-brand-tint' : 'hover:bg-slate-200/50 dark:hover:bg-slate-800/60'"
              @click="activeView = 'requests'"
            >
              <div class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand text-white shadow-sm">
                <span class="i-lucide-user-plus text-base" />
              </div>
              <div class="min-w-0 flex-1">
                <div class="text-xs font-semibold text-ink">新的朋友</div>
                <div class="truncate text-[11px] text-muted">好友申请与验证通知</div>
              </div>
              <span
                v-if="pendingRequests.length > 0"
                class="flex h-5 min-w-[20px] items-center justify-center rounded-full bg-rose-500 px-1.5 text-[11px] font-semibold text-white"
              >
                {{ pendingRequests.length }}
              </span>
            </button>

            <button
              class="flex w-full items-center gap-3 rounded-xl p-2.5 text-left transition"
              :class="activeView === 'groups' ? 'bg-brand-tint' : 'hover:bg-slate-200/50 dark:hover:bg-slate-800/60'"
              @click="activeView = 'groups'"
            >
              <div class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-tint text-brand">
                <span class="i-lucide-users text-base" />
              </div>
              <div class="min-w-0 flex-1">
                <div class="text-xs font-semibold text-ink">我的群聊</div>
                <div class="truncate text-[11px] text-muted">{{ store.groups.length }} 个已加入群组</div>
              </div>
              <span class="text-xs text-muted">{{ store.groups.length }}</span>
            </button>
          </div>

          <!-- Friends List -->
          <div class="space-y-1">
            <div class="px-2.5 text-[11px] font-semibold uppercase tracking-wide text-muted">
              我的好友 ({{ filteredFriends.length }})
            </div>
            <button
              v-for="friend in filteredFriends"
              :key="friend.id"
              class="flex w-full items-center gap-3 rounded-xl p-2 text-left transition"
              :class="activeView === String(friend.id) ? 'bg-brand-tint' : 'hover:bg-slate-200/50 dark:hover:bg-slate-800/60'"
              @click="activeView = String(friend.id)"
            >
              <UserAvatar
                :name="friend.nickName"
                :id="friend.id"
                :online="store.isOnline(friend.id)"
                :size="36"
                rounded="full"
              />
              <div class="min-w-0 flex-1">
                <div class="truncate text-xs font-semibold text-ink">{{ friend.nickName }}</div>
                <div class="mt-0.5 truncate text-[11px] text-muted">
                  {{ store.isOnline(friend.id) ? '在线' : '离线' }}
                  <span v-if="friend.isTop" class="ml-1 text-brand">· 置顶</span>
                </div>
              </div>
            </button>
            <n-empty v-if="!filteredFriends.length" description="暂无匹配好友" size="small" class="py-10" />
          </div>
        </div>
      </n-scrollbar>
    </aside>

    <!-- Right Column: Detail Panel -->
    <main class="flex min-w-0 flex-1 flex-col overflow-y-auto bg-panel p-6 sm:p-8">
      <!-- View 1: Friend Requests -->
      <div v-if="activeView === 'requests'" class="mx-auto w-full max-w-xl space-y-4">
        <div class="flex items-center justify-between border-b border-line pb-3">
          <h2 class="m-0 text-base font-bold text-ink">新的朋友</h2>
          <button
            class="rounded-xl bg-brand-tint px-3 py-1.5 text-xs font-medium text-brand transition hover:opacity-90"
            @click="showAddModal = true"
          >
            + 添加好友
          </button>
        </div>

        <div v-if="pendingRequests.length" class="space-y-3">
          <div
            v-for="req in pendingRequests"
            :key="req.id"
            class="flex items-center justify-between gap-4 rounded-2xl border border-line bg-soft/50 p-4"
          >
            <div class="flex min-w-0 items-center gap-3">
              <UserAvatar :name="applicantName(req.fromUserId)" :id="req.fromUserId" :size="42" rounded="full" />
              <div class="min-w-0">
                <div class="text-sm font-semibold text-ink">{{ applicantName(req.fromUserId) }}</div>
                <div class="mt-0.5 truncate text-xs text-muted">
                  {{ req.message || '请求添加你为好友' }} · {{ formatListTime(Number(req.applyTime) || 0) }}
                </div>
              </div>
            </div>
            <div class="flex shrink-0 gap-2">
              <button
                :disabled="handlingFromId === req.fromUserId"
                class="rounded-xl bg-brand px-3.5 py-1.5 text-xs font-medium text-white shadow-sm transition hover:opacity-95 disabled:opacity-50"
                @click="handleRequest(req.fromUserId, 1)"
              >
                同意
              </button>
              <button
                :disabled="handlingFromId === req.fromUserId"
                class="rounded-xl border border-line bg-panel px-3.5 py-1.5 text-xs text-muted transition hover:text-ink disabled:opacity-50"
                @click="handleRequest(req.fromUserId, 2)"
              >
                忽略
              </button>
            </div>
          </div>
        </div>

        <n-empty v-else description="暂无新的好友申请" class="py-20" />
      </div>

      <!-- View 2: My Groups -->
      <div v-else-if="activeView === 'groups'" class="mx-auto w-full max-w-xl space-y-4">
        <div class="flex items-center justify-between border-b border-line pb-3">
          <h2 class="m-0 text-base font-bold text-ink">我的群聊 ({{ store.groups.length }})</h2>
          <button
            class="rounded-xl bg-brand px-3.5 py-1.5 text-xs font-medium text-white shadow-sm transition hover:opacity-95"
            @click="showCreateGroup = true"
          >
            + 新建群聊
          </button>
        </div>

        <div v-if="store.groups.length" class="space-y-3">
          <div
            v-for="group in store.groups"
            :key="group.id"
            class="flex items-center justify-between gap-4 rounded-2xl border border-line bg-soft/50 p-4"
          >
            <div class="flex min-w-0 items-center gap-3">
              <UserAvatar :name="group.showGroupName || group.name" :id="group.id" :group="true" :size="44" />
              <div class="min-w-0">
                <div class="truncate text-sm font-semibold text-ink">{{ group.showGroupName || group.name }}</div>
                <div class="mt-0.5 truncate text-xs text-muted">{{ group.notice || '暂无群公告' }}</div>
              </div>
            </div>
            <button
              class="shrink-0 rounded-xl bg-brand px-3.5 py-1.5 text-xs font-medium text-white shadow-sm transition hover:opacity-95"
              @click="store.openConversation(group.id)"
            >
              发消息
            </button>
          </div>
        </div>

        <n-empty v-else description="还没有加入任何群聊" class="py-20" />
      </div>

      <!-- View 3: Friend Profile Card -->
      <div v-else-if="selectedFriend" class="mx-auto my-auto w-full max-w-lg space-y-6">
        <div class="flex items-center gap-5 border-b border-line pb-6">
          <UserAvatar
            :name="selectedFriend.nickName"
            :id="selectedFriend.id"
            :online="store.isOnline(selectedFriend.id)"
            :size="76"
          />
          <div class="min-w-0">
            <div class="flex flex-wrap items-center gap-2">
              <h2 class="m-0 truncate text-xl font-bold text-ink">{{ selectedFriend.nickName }}</h2>
              <span
                class="rounded-full px-2.5 py-0.5 text-xs font-medium"
                :class="
                  store.isOnline(selectedFriend.id)
                    ? 'bg-brand-tint text-brand'
                    : 'bg-soft text-muted'
                "
              >
                {{ store.isOnline(selectedFriend.id) ? '在线' : '离线' }}
              </span>
              <span
                v-for="terminal in store.onlineTerminalLabels(selectedFriend.id)"
                :key="terminal"
                class="rounded-md bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-medium text-emerald-600 dark:text-emerald-400"
              >
                {{ terminal }}
              </span>
            </div>
            <div class="mt-1 font-mono text-xs text-muted">
              LawID: {{ selectedFriendInfo?.userName || selectedFriend.id }}
            </div>
          </div>
        </div>

        <div class="space-y-3 text-xs">
          <div class="flex justify-between border-b border-line/70 py-2.5">
            <span class="text-muted">用户 ID</span>
            <span class="font-mono font-medium text-ink">{{ selectedFriend.id }}</span>
          </div>
          <div class="flex justify-between border-b border-line/70 py-2.5">
            <span class="text-muted">个性签名</span>
            <span class="text-ink">{{ selectedFriendInfo?.signature || '这个人很懒，什么都没留下' }}</span>
          </div>
          <div class="flex items-center justify-between border-b border-line/70 py-2">
            <span class="text-muted">会话置顶</span>
            <n-switch
              size="small"
              :value="Boolean(selectedFriend.isTop)"
              :loading="updatingTop"
              @update:value="toggleFriendTop"
            />
          </div>
          <div class="flex items-center justify-between border-b border-line/70 py-2">
            <span class="text-muted">消息免打扰</span>
            <n-switch
              size="small"
              :value="Boolean(selectedFriend.isDnd)"
              :loading="updatingDnd"
              @update:value="toggleFriendDnd"
            />
          </div>
        </div>

        <div class="grid grid-cols-3 gap-3 pt-2">
          <button
            class="flex items-center justify-center gap-1.5 rounded-xl bg-brand py-2.5 text-xs font-semibold text-white shadow-md shadow-brand/25 transition hover:opacity-95"
            @click="store.openConversation(selectedFriend.id)"
          >
            <span class="i-lucide-message-circle" />
            <span>发消息</span>
          </button>
          <button
            class="flex items-center justify-center gap-1.5 rounded-xl bg-brand-tint py-2.5 text-xs font-medium text-brand transition hover:opacity-90"
            @click="notReady('语音通话')"
          >
            <span class="i-lucide-phone" />
            <span>语音</span>
          </button>
          <button
            class="flex items-center justify-center gap-1.5 rounded-xl bg-brand-tint py-2.5 text-xs font-medium text-brand transition hover:opacity-90"
            @click="notReady('视频通话')"
          >
            <span class="i-lucide-video" />
            <span>视频</span>
          </button>
        </div>

        <div class="pt-1">
          <n-popconfirm
            :show-icon="false"
            positive-text="确认删除"
            negative-text="取消"
            @positive-click="confirmDeleteFriend"
          >
            <template #trigger>
              <button
                :disabled="deletingFriend"
                class="flex w-full items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50/70 py-2.5 text-xs font-semibold text-rose-600 transition hover:bg-rose-100 disabled:opacity-50 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-400 dark:hover:bg-rose-500/20"
              >
                <span class="i-lucide-user-x" />
                <span>{{ deletingFriend ? '正在删除…' : '删除好友' }}</span>
              </button>
            </template>
            删除后将解除与 {{ selectedFriend.nickName }} 的好友关系，确认删除？
          </n-popconfirm>
        </div>
      </div>

      <div v-else class="flex flex-1 items-center justify-center">
        <n-empty description="选择一位好友查看资料" />
      </div>
    </main>

    <!-- Add Friend Modal -->
    <n-modal v-model:show="showAddModal" preset="card" title="添加好友" class="w-[440px]">
      <div class="space-y-4">
        <n-input v-model:value="searchKeyword" clearable placeholder="输入对方 LawID / 用户名 / 用户 ID 搜索">
          <template #prefix>
            <span class="i-lucide-search text-muted" />
          </template>
        </n-input>

        <div v-if="searching" class="py-6 text-center text-xs text-muted">正在搜索…</div>

        <div v-else-if="searchResults.length" class="space-y-2">
          <div
            v-for="user in searchResults"
            :key="user.id"
            class="flex items-center justify-between gap-3 rounded-xl border border-line p-3"
          >
            <div class="flex min-w-0 items-center gap-2.5">
              <UserAvatar :name="user.nickName" :id="user.id" :online="store.isOnline(String(user.id))" :size="38" />
              <div class="min-w-0">
                <div class="truncate text-xs font-semibold text-ink">{{ user.nickName }}</div>
                <div class="truncate font-mono text-[11px] text-muted">
                  {{ user.userName ? `@${user.userName}` : `ID ${user.id}` }}
                </div>
              </div>
            </div>
            <n-button v-if="store.isFriend(String(user.id))" size="tiny" secondary @click="store.openConversation(String(user.id)); showAddModal = false">
              发消息
            </n-button>
            <n-button v-else-if="isPending(String(user.id))" size="tiny" disabled>已申请</n-button>
            <n-button v-else size="tiny" type="primary" @click="addTarget = user">添加</n-button>
          </div>
        </div>

        <n-empty v-else-if="searched" description="未找到相关用户" size="small" class="py-6" />

        <div v-if="addTarget" class="space-y-3 border-t border-line pt-4">
          <div class="text-xs font-medium text-ink">向 {{ addTarget.nickName }} 发送好友申请</div>
          <n-input v-model:value="greeting" type="textarea" :rows="2" placeholder="输入验证留言" />
          <div class="flex justify-end gap-2">
            <n-button size="small" @click="addTarget = null">取消</n-button>
            <n-button size="small" type="primary" :loading="submittingAdd" @click="submitAddFriend">发送申请</n-button>
          </div>
        </div>
      </div>
    </n-modal>

    <!-- Create Group Modal -->
    <n-modal v-model:show="showCreateGroup" preset="card" title="新建群聊" class="w-[440px]">
      <p class="mb-3 mt-0 text-xs text-muted">选择好友，群名称将自动生成。</p>
      <n-scrollbar style="max-height: 280px">
        <n-checkbox-group v-model:value="selectedGroupFriends">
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
      <template #footer>
        <div class="flex justify-end gap-2">
          <n-button size="small" @click="showCreateGroup = false">取消</n-button>
          <n-button size="small" type="primary" :loading="creatingGroup" :disabled="!selectedGroupFriends.length" @click="createGroup">
            创建 ({{ selectedGroupFriends.length }})
          </n-button>
        </div>
      </template>
    </n-modal>
  </div>
</template>
