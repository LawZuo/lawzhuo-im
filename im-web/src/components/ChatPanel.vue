<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import {
  NButton,
  NCheckbox,
  NCheckboxGroup,
  NEmpty,
  NModal,
  NPopconfirm,
  NPopover,
  NScrollbar,
  NSwitch,
  NTooltip,
  useMessage
} from 'naive-ui'
import { useAppStore } from '@/stores/app'
import { mockGroupMemberIds } from '@/mock/data'
import { formatDayDivider } from '@/utils/time'
import GroupMgmtDrawer, { type GroupMemberItem } from './GroupMgmtDrawer.vue'
import GroupMessageHistory from './GroupMessageHistory.vue'
import MessageBubble from './MessageBubble.vue'
import UserAvatar from './UserAvatar.vue'
import type { ChatMessage } from '@/types/chat'

const store = useAppStore()
const conversation = computed(() => store.activeConversation)
const isGroup = computed(() => conversation.value?.kind === 'group')
const message = useMessage()
const draft = ref('')
const scrollArea = ref<HTMLElement | null>(null)
const drawerOpen = ref(false)
const muteAll = ref(false)
const selectedMember = ref<GroupMemberItem | null>(null)
const receiptRequested = ref(false)
const historyVisible = ref(false)
const readedVisible = ref(false)
const readedLoading = ref(false)
const readedError = ref('')
const readedIds = ref<string[]>([])
const readedTarget = ref<ChatMessage | null>(null)
let readedRequestVersion = 0
const pageVisible = ref(document.visibilityState !== 'hidden')
const readError = ref('')

function updateVisibility() { pageVisible.value = document.visibilityState !== 'hidden' }
onMounted(() => document.addEventListener('visibilitychange', updateVisibility))
onUnmounted(() => document.removeEventListener('visibilitychange', updateVisibility))

const latestGroupMessageId = computed(() => {
  if (!isGroup.value) return ''
  return store.activeMessages.reduce((max, item) =>
    item.status !== 0 && item.status !== 2 && /^\d+$/.test(item.id) && BigInt(item.id) > BigInt(max || '0') ? item.id : max, '')
})

async function markRead() {
  const groupId = conversation.value?.id
  if (!isGroup.value || !groupId || !latestGroupMessageId.value || !pageVisible.value || store.activeTab !== 'chats') return
  try {
    await store.markGroupRead(groupId, latestGroupMessageId.value)
    if (conversation.value?.id === groupId) readError.value = ''
  } catch (cause) {
    if (conversation.value?.id === groupId) readError.value = cause instanceof Error ? cause.message : '已读状态同步失败'
  }
}

watch(() => [store.activeId, store.activeTab, latestGroupMessageId.value, pageVisible.value], () => { void markRead() }, { flush: 'post', immediate: true })

async function showReadedUsers(item: ChatMessage) {
  const version = ++readedRequestVersion
  readedTarget.value = item
  readedVisible.value = true
  readedLoading.value = true
  readedError.value = ''
  readedIds.value = []
  try {
    const ids = await store.findGroupReadedUsers(item.conversationId, item.id)
    if (version === readedRequestVersion) readedIds.value = ids
  } catch (cause) {
    if (version === readedRequestVersion) readedError.value = cause instanceof Error ? cause.message : '已读用户加载失败'
  } finally {
    if (version === readedRequestVersion) readedLoading.value = false
  }
}

const emojis = ['😀', '😂', '🥰', '😎', '🤔', '👍', '👏', '🙏', '🎉', '🔥', '💪', '👌', '❤️', '🌈', '☕', '✨']

const grouped = computed(() => {
  const result: Array<{ message: ChatMessage; divider?: string }> = []
  let lastDay = ''
  for (const item of store.activeMessages) {
    const day = new Date(item.sendTime).toDateString()
    result.push({ message: item, divider: day === lastDay ? undefined : formatDayDivider(item.sendTime) })
    lastDay = day
  }
  return result
})

const groupInfo = computed(() =>
  store.groups.find((group) => group.id === conversation.value?.id) || null
)

const members = computed<GroupMemberItem[]>(() => {
  if (!isGroup.value || !conversation.value) return []
  const groupId = conversation.value.id
  const ownerId = String(groupInfo.value?.ownerId || '')
  const selfId = String(store.currentUser?.id || '')

  if (store.groupMembers.length) {
    return store.groupMembers
      .map((member) => {
        const id = String(member.userId)
        const info = store.userInfo(id)
        return {
          id,
          name: member.remarkNickName || member.showNickName || store.friendName(id),
          userName: info?.userName,
          signature: info?.signature,
          online: store.isFriend(id) ? store.isOnline(id) : member.online ?? store.isOnline(id),
          isOwner: ownerId === id,
          isSelf: selfId === id
        }
      })
      .sort(memberSort)
  }

  const ids = new Set<string>()
  if (ownerId) ids.add(ownerId)
  if (store.useMock) {
    for (const id of mockGroupMemberIds[groupId] || []) ids.add(id)
  }
  for (const item of store.activeMessages) {
    if (item.senderId && item.senderId !== 'system') ids.add(item.senderId)
  }
  if (selfId) ids.add(selfId)

  return [...ids]
    .map((id) => {
      const info = store.userInfo(id)
      return {
        id,
        name: store.friendName(id),
        userName: info?.userName,
        signature: info?.signature,
        online: store.isOnline(id),
        isOwner: ownerId === id,
        isSelf: selfId === id
      }
    })
    .sort(memberSort)
})

function memberSort(a: GroupMemberItem, b: GroupMemberItem) {
  const rank = (item: GroupMemberItem) => (item.isOwner ? 0 : item.isSelf ? 1 : 2)
  return rank(a) - rank(b) || a.name.localeCompare(b.name, 'zh-CN')
}

const onlineMemberCount = computed(() => members.value.filter((m) => m.online).length)

const headerStatus = computed(() => {
  if (!conversation.value) return ''
  if (conversation.value.kind === 'group') {
    return `${onlineMemberCount.value || 1} 人在线 · 共 ${members.value.length} 人`
  }
  if (!store.isOnline(conversation.value.id)) return '离线'
  const terminals = store.onlineTerminalLabels(conversation.value.id)
  return terminals.length ? `在线 · ${terminals.join(' / ')}` : '在线'
})

const activeFriend = computed(() => {
  if (!conversation.value || isGroup.value) return null
  return store.friends.find((f) => String(f.id) === String(conversation.value?.id)) || null
})

const updatingFriendTop = ref(false)
const updatingFriendDnd = ref(false)
const deletingFriend = ref(false)

async function toggleChatFriendTop(val: boolean) {
  if (!activeFriend.value || updatingFriendTop.value) return
  updatingFriendTop.value = true
  try {
    await store.setFriendTop(activeFriend.value.id, val)
    message.success(val ? '已置顶该会话' : '已取消置顶')
  } catch (error) {
    message.error(error instanceof Error ? error.message : '操作失败')
  } finally {
    updatingFriendTop.value = false
  }
}

async function toggleChatFriendDnd(val: boolean) {
  if (!activeFriend.value || updatingFriendDnd.value) return
  updatingFriendDnd.value = true
  try {
    await store.setFriendDnd(activeFriend.value.id, val)
    message.success(val ? '已开启免打扰' : '已关闭免打扰')
  } catch (error) {
    message.error(error instanceof Error ? error.message : '操作失败')
  } finally {
    updatingFriendDnd.value = false
  }
}

async function confirmDeleteChatFriend() {
  if (!activeFriend.value || deletingFriend.value) return
  deletingFriend.value = true
  try {
    const name = activeFriend.value.nickName
    await store.deleteFriend(activeFriend.value.id)
    message.success(`已解除与 ${name} 的好友关系`)
  } catch (error) {
    message.error(error instanceof Error ? error.message : '删除好友失败')
  } finally {
    deletingFriend.value = false
  }
}

const isOwner = computed(() => Boolean(groupInfo.value?.ownerId)
  && String(groupInfo.value?.ownerId) === String(store.currentUser?.id || ''))

function isMessageFromOwner(msg: ChatMessage) {
  return isGroup.value && Boolean(groupInfo.value?.ownerId)
    && String(msg.senderId) === String(groupInfo.value?.ownerId)
}

// ---------- Invite Members ----------
const inviteVisible = ref(false)
const inviteSelected = ref<string[]>([])
const inviting = ref(false)

const inviteCandidates = computed(() => {
  const joined = new Set(members.value.map((member) => member.id))
  return store.friends.filter((friend) => !joined.has(String(friend.id)))
})

async function submitInvite() {
  if (!inviteSelected.value.length || !conversation.value) return
  inviting.value = true
  try {
    await store.inviteGroupMembers(conversation.value.id, [...inviteSelected.value])
    message.success(`已邀请 ${inviteSelected.value.length} 位好友入群`)
    inviteVisible.value = false
    inviteSelected.value = []
  } catch (error) {
    message.error(error instanceof Error ? error.message : '邀请失败')
  } finally {
    inviting.value = false
  }
}

const memberModalVisible = computed({
  get: () => selectedMember.value !== null,
  set: (value: boolean) => {
    if (!value) selectedMember.value = null
  }
})

function scrollToBottom() {
  nextTick(() => {
    if (scrollArea.value) scrollArea.value.scrollTop = scrollArea.value.scrollHeight
  })
}

watch(
  () => [store.activeId, store.activeMessages.length],
  () => scrollToBottom(),
  { immediate: true, flush: 'post' }
)

watch(
  () => store.activeId,
  (id) => {
    historyVisible.value = false
    readedVisible.value = false
    readedRequestVersion += 1
    readError.value = ''
    receiptRequested.value = false
    drawerOpen.value = false
    muteAll.value = false
    selectedMember.value = null
    inviteSelected.value = []
    store.groupMembers = []
    if (id && store.conversations.some((item) => item.id === id && item.kind === 'group')) {
      void store.loadGroupMembers(id).catch(() => { store.groupMembers = [] })
    }
  }
)

function insertEmoji(emoji: string) {
  draft.value += emoji
}

function handleKeydown(event: KeyboardEvent) {
  if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
    event.preventDefault()
    void send()
  }
}

async function send() {
  if (isGroup.value && muteAll.value && !isOwner.value) {
    message.warning('当前已开启全员禁言')
    return
  }
  const content = draft.value.trim()
  if (!content) return
  draft.value = ''
  try {
    await store.sendText(content, isGroup.value && receiptRequested.value)
    scrollToBottom()
  } catch (error) {
    draft.value = content
    message.error(error instanceof Error ? error.message : '发送失败')
  }
}

const imageInput = ref<HTMLInputElement | null>(null)
const fileInput = ref<HTMLInputElement | null>(null)
const uploadingKind = ref<'image' | 'file' | null>(null)
const mutedForMe = computed(() => isGroup.value && muteAll.value && !isOwner.value)

async function handleImageSelected(file: File | undefined) {
  if (!file || uploadingKind.value) return
  if (mutedForMe.value) {
    message.warning('当前已开启全员禁言')
    return
  }
  uploadingKind.value = 'image'
  try {
    await store.sendImage(file, isGroup.value && receiptRequested.value)
    scrollToBottom()
  } catch (error) {
    message.error(error instanceof Error ? error.message : '图片发送失败')
  } finally {
    uploadingKind.value = null
  }
}

async function onImageInputChange(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  await handleImageSelected(file)
}

async function onFileInputChange(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file || uploadingKind.value) return
  if (mutedForMe.value) {
    message.warning('当前已开启全员禁言')
    return
  }
  uploadingKind.value = 'file'
  try {
    await store.sendFile(file, isGroup.value && receiptRequested.value)
    scrollToBottom()
  } catch (error) {
    message.error(error instanceof Error ? error.message : '文件发送失败')
  } finally {
    uploadingKind.value = null
  }
}

function handlePaste(event: ClipboardEvent) {
  const items = event.clipboardData?.items
  if (!items) return
  for (const item of items) {
    if (item.type.startsWith('image/')) {
      const file = item.getAsFile()
      if (file) {
        event.preventDefault()
        void handleImageSelected(file)
        return
      }
    }
  }
}

function startChatWith(member: GroupMemberItem) {
  store.openConversation(member.id)
  selectedMember.value = null
  drawerOpen.value = false
}

function notReady(name: string) {
  message.info(`${name}功能将在后续版本开放`)
}
</script>

<template>
  <section class="flex h-full min-w-0 flex-1 bg-panel">
    <template v-if="conversation">
      <!-- Main Chat Column -->
      <div class="flex min-w-0 flex-1 flex-col">
        <!-- Header -->
        <header class="flex h-16 shrink-0 items-center justify-between border-b border-line bg-panel px-5">
          <div class="flex min-w-0 items-center gap-3">
            <UserAvatar
              :name="conversation.name"
              :id="conversation.id"
              :group="conversation.kind === 'group'"
              :online="conversation.kind === 'private' ? store.isOnline(conversation.id) : undefined"
              :size="40"
            />
            <div class="min-w-0">
              <div class="flex items-center gap-2">
                <h2 class="m-0 truncate text-sm font-semibold text-ink">
                  {{ conversation.name }}
                  <span v-if="isGroup && members.length" class="font-normal text-muted">({{ members.length }})</span>
                </h2>
                <span
                  v-if="conversation.dnd"
                  class="i-lucide-bell-off text-xs text-muted"
                  title="已开启免打扰"
                />
                <span
                  v-if="isGroup && muteAll"
                  class="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-medium text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-400"
                >
                  全员禁言
                </span>
              </div>
              <p class="m-0 mt-0.5 truncate text-xs text-muted">{{ headerStatus }}</p>
            </div>
          </div>

          <div class="flex items-center gap-1.5 text-muted">
            <n-tooltip v-if="isGroup" trigger="hover">
              <template #trigger>
                <button
                  class="flex h-9 items-center gap-1.5 rounded-xl px-3 text-xs font-medium transition"
                  :class="drawerOpen ? 'bg-brand-tint text-brand' : 'hover:bg-soft hover:text-ink'"
                  @click="drawerOpen = !drawerOpen"
                >
                  <span class="i-lucide-sliders-horizontal text-sm" />
                  <span>{{ drawerOpen ? '群管理已展开' : '群聊管理' }}</span>
                </button>
              </template>
              群成员、公告与权限管理
            </n-tooltip>

            <n-tooltip v-if="isGroup" trigger="hover">
              <template #trigger>
                <button class="flex h-9 w-9 items-center justify-center rounded-xl transition hover:bg-soft hover:text-ink" @click="historyVisible = true">
                  <span class="i-lucide-history text-base" />
                </button>
              </template>
              历史消息
            </n-tooltip>

            <n-tooltip trigger="hover">
              <template #trigger>
                <button class="flex h-9 w-9 items-center justify-center rounded-xl transition hover:bg-soft hover:text-ink" @click="notReady('语音通话')">
                  <span class="i-lucide-phone text-base" />
                </button>
              </template>
              语音通话
            </n-tooltip>

            <n-tooltip trigger="hover">
              <template #trigger>
                <button class="flex h-9 w-9 items-center justify-center rounded-xl transition hover:bg-soft hover:text-ink" @click="notReady('视频会议')">
                  <span class="i-lucide-video text-base" />
                </button>
              </template>
              视频会议
            </n-tooltip>

            <n-tooltip trigger="hover">
              <template #trigger>
                <button class="flex h-9 w-9 items-center justify-center rounded-xl transition hover:bg-soft hover:text-ink" @click="notReady('搜索聊天记录')">
                  <span class="i-lucide-search text-base" />
                </button>
              </template>
              搜索聊天记录
            </n-tooltip>

            <n-popover v-if="!isGroup && activeFriend" trigger="click" placement="bottom-end" :width="236">
              <template #trigger>
                <button class="flex h-9 w-9 items-center justify-center rounded-xl transition hover:bg-soft hover:text-ink" title="好友设置">
                  <span class="i-lucide-sliders-horizontal text-base" />
                </button>
              </template>
              <div class="space-y-3 py-1 text-xs">
                <div class="font-semibold text-ink">好友设置</div>
                <div class="flex items-center justify-between">
                  <span class="text-muted">会话置顶</span>
                  <n-switch
                    size="small"
                    :value="Boolean(activeFriend.isTop)"
                    :loading="updatingFriendTop"
                    @update:value="toggleChatFriendTop"
                  />
                </div>
                <div class="flex items-center justify-between">
                  <span class="text-muted">消息免打扰</span>
                  <n-switch
                    size="small"
                    :value="Boolean(activeFriend.isDnd)"
                    :loading="updatingFriendDnd"
                    @update:value="toggleChatFriendDnd"
                  />
                </div>
                <div class="border-t border-line pt-2.5">
                  <n-popconfirm
                    :show-icon="false"
                    positive-text="确认删除"
                    negative-text="取消"
                    @positive-click="confirmDeleteChatFriend"
                  >
                    <template #trigger>
                      <button
                        :disabled="deletingFriend"
                        class="flex w-full items-center justify-center gap-1.5 rounded-lg bg-rose-50 py-1.5 font-medium text-rose-600 transition hover:bg-rose-100 disabled:opacity-50 dark:bg-rose-500/15 dark:text-rose-400"
                      >
                        <span class="i-lucide-user-x" />
                        <span>{{ deletingFriend ? '正在删除…' : '删除好友' }}</span>
                      </button>
                    </template>
                    删除后将解除与 {{ activeFriend.nickName }} 的好友关系，确认删除？
                  </n-popconfirm>
                </div>
              </div>
            </n-popover>
          </div>
        </header>

        <!-- Messages Stream -->
        <div ref="scrollArea" class="min-h-0 flex-1 overflow-y-auto bg-soft/40 px-5 py-4 dark:bg-slate-950/30">
          <div class="mx-auto flex max-w-[860px] flex-col">
            <!-- Group Notice Banner -->
            <div
              v-if="isGroup && groupInfo?.notice"
              class="mb-4 flex items-start gap-2 rounded-xl border border-brand/20 bg-brand-tint px-3.5 py-2.5 text-xs text-brand"
            >
              <span class="i-lucide-megaphone mt-0.5 shrink-0" />
              <div class="leading-relaxed">
                <span class="font-semibold">群公告：</span>{{ groupInfo.notice }}
              </div>
            </div>

            <template v-if="grouped.length">
              <template v-for="(entry, index) in grouped" :key="`${entry.message.id}-${index}`">
                <div v-if="entry.divider" class="my-4 flex justify-center">
                  <span class="rounded-full bg-panel px-3 py-1 text-[11px] text-muted shadow-sm">{{ entry.divider }}</span>
                </div>
                <MessageBubble
                  :message="entry.message"
                  :show-sender-name="conversation.kind === 'group' && entry.message.direction === 'in'"
                  :is-owner="isMessageFromOwner(entry.message)"
                  :show-receipt="isGroup"
                  @readed-users="showReadedUsers"
                />
              </template>
            </template>
            <n-empty v-else description="还没有消息，打个招呼吧" class="py-24" />
          </div>
        </div>

        <!-- Composer -->
        <footer class="shrink-0 border-t border-line bg-panel p-3.5">
          <div v-if="readError" class="mx-auto mb-2 max-w-[860px] text-xs text-muted" role="alert">
            {{ readError }} <button class="text-brand hover:underline" @click="markRead">重试同步已读</button>
          </div>

          <div class="mx-auto max-w-[860px] rounded-2xl border border-line bg-soft/60 p-2.5 transition focus-within:border-brand focus-within:ring-2 focus-within:ring-brand/15">
            <div class="mb-2 flex items-center gap-1.5">
              <n-popover trigger="click" placement="top-start" :width="248">
                <template #trigger>
                  <button class="icon-btn h-7 w-7 text-base text-muted" title="表情">
                    <span class="i-lucide-smile" />
                  </button>
                </template>
                <div class="grid grid-cols-8 gap-1">
                  <button
                    v-for="emoji in emojis"
                    :key="emoji"
                    class="rounded-md p-1 text-lg hover:bg-soft"
                    @click="insertEmoji(emoji)"
                  >
                    {{ emoji }}
                  </button>
                </div>
              </n-popover>
              <button
                type="button"
                class="icon-btn h-7 w-7 text-base text-muted disabled:cursor-not-allowed disabled:opacity-45"
                title="发送图片"
                :disabled="Boolean(uploadingKind) || mutedForMe"
                @click="imageInput?.click()"
              >
                <span :class="uploadingKind === 'image' ? 'i-lucide-loader-circle animate-spin text-brand' : 'i-lucide-image'" />
              </button>
              <button
                type="button"
                class="icon-btn h-7 w-7 text-base text-muted disabled:cursor-not-allowed disabled:opacity-45"
                title="发送文件"
                :disabled="Boolean(uploadingKind) || mutedForMe"
                @click="fileInput?.click()"
              >
                <span :class="uploadingKind === 'file' ? 'i-lucide-loader-circle animate-spin text-brand' : 'i-lucide-paperclip'" />
              </button>
              <input ref="imageInput" type="file" accept="image/*" class="hidden" @change="onImageInputChange">
              <input ref="fileInput" type="file" class="hidden" @change="onFileInputChange">
              <span v-if="uploadingKind" class="text-[11px] text-brand">
                {{ uploadingKind === 'image' ? '正在上传图片…' : '正在上传文件…' }}
              </span>
              <n-checkbox v-if="isGroup" v-model:checked="receiptRequested" size="small" class="ml-2 text-xs">
                回执消息
              </n-checkbox>
              <span class="ml-auto hidden text-[11px] text-muted sm:inline">Enter 发送 · Shift+Enter 换行</span>
            </div>

            <div class="flex items-end gap-2">
              <textarea
                v-model="draft"
                rows="2"
                :placeholder="
                  mutedForMe
                    ? '🔇 当前已开启全员禁言（仅群主/管理员可发言）'
                    : `输入消息到 ${conversation.name}...`
                "
                :disabled="mutedForMe"
                class="flex-1 resize-none bg-transparent px-1 py-1 text-xs leading-relaxed text-ink placeholder-muted outline-none disabled:cursor-not-allowed"
                @keydown="handleKeydown"
                @paste="handlePaste"
              />
              <button
                :disabled="!draft.trim() || (isGroup && muteAll && !isOwner)"
                class="shrink-0 rounded-xl bg-brand px-4 py-1.5 text-xs font-medium text-white shadow-sm transition hover:opacity-95 disabled:opacity-45"
                @click="send"
              >
                发送
              </button>
            </div>
          </div>
        </footer>
      </div>

      <!-- Right Interactive Group Management Drawer -->
      <transition name="fade">
        <GroupMgmtDrawer
          v-if="isGroup && drawerOpen"
          :group-id="conversation.id"
          :group-info="groupInfo"
          :members="members"
          :is-owner="isOwner"
          :mute-all="muteAll"
          @update:mute-all="muteAll = $event"
          @close="drawerOpen = false"
          @invite="inviteVisible = true"
          @select-member="selectedMember = $event"
        />
      </transition>
    </template>

    <div v-else class="flex h-full flex-1 items-center justify-center bg-soft/30">
      <n-empty description="选择一个会话开始聊天" />
    </div>

    <!-- Group History Modal -->
    <GroupMessageHistory
      v-if="isGroup && conversation"
      v-model:show="historyVisible"
      :group-id="conversation.id"
      @readed-users="showReadedUsers"
    />

    <!-- Readed Users Modal -->
    <n-modal v-model:show="readedVisible" preset="card" title="已读用户" class="w-[400px]">
      <p v-if="readedLoading" class="text-xs text-muted">正在加载…</p>
      <div v-else-if="readedError" role="alert">
        <p class="text-xs text-rose-500">{{ readedError }}</p>
        <n-button v-if="readedTarget" size="small" @click="showReadedUsers(readedTarget)">重试</n-button>
      </div>
      <n-scrollbar v-else-if="readedIds.length" style="max-height: 340px">
        <div v-for="id in readedIds" :key="id" class="flex items-center gap-3 py-2">
          <UserAvatar :name="store.friendName(id)" :id="id" :size="32" rounded="full" />
          <div>
            <div class="text-xs font-semibold">{{ members.find((item) => item.id === id)?.name || store.friendName(id) }}</div>
            <div class="text-[11px] text-muted">ID {{ id }}</div>
          </div>
        </div>
      </n-scrollbar>
      <n-empty v-else description="暂无已读用户" />
    </n-modal>

    <!-- Member Detail Modal -->
    <n-modal v-model:show="memberModalVisible" preset="card" title="成员资料" class="w-[380px]">
      <template v-if="selectedMember">
        <div class="flex items-center gap-4">
          <UserAvatar
            :name="selectedMember.name"
            :id="selectedMember.id"
            :online="selectedMember.online"
            :size="56"
          />
          <div class="min-w-0">
            <h3 class="m-0 truncate text-base font-bold">{{ selectedMember.name }}</h3>
            <p class="m-0 mt-1 font-mono text-xs text-muted">
              {{ selectedMember.userName ? `LawID: ${selectedMember.userName}` : `ID ${selectedMember.id}` }}
            </p>
          </div>
        </div>
        <div class="mt-5 space-y-2.5 rounded-xl bg-soft px-4 py-3 text-xs">
          <div class="flex justify-between gap-4">
            <span class="text-muted">在线状态</span>
            <span class="font-medium">{{ selectedMember.online ? '在线' : '离线' }}</span>
          </div>
          <div class="flex justify-between gap-4">
            <span class="text-muted">群内身份</span>
            <span class="font-medium">{{ selectedMember.isOwner ? '群主' : selectedMember.isSelf ? '我' : '成员' }}</span>
          </div>
          <div v-if="selectedMember.signature" class="border-t border-line pt-2.5">
            <div class="mb-1 text-muted">个性签名</div>
            <div class="leading-5">{{ selectedMember.signature }}</div>
          </div>
        </div>
      </template>
      <template #footer>
        <div v-if="selectedMember" class="flex justify-end gap-2">
          <n-button size="small" @click="selectedMember = null">关闭</n-button>
          <n-button v-if="!selectedMember.isSelf" size="small" type="primary" @click="startChatWith(selectedMember)">
            发消息
          </n-button>
        </div>
      </template>
    </n-modal>

    <!-- Invite Members Modal -->
    <n-modal v-model:show="inviteVisible" preset="card" title="邀请好友入群" class="w-[440px]">
      <p class="mb-3 mt-0 text-xs text-muted">选择要邀请的好友，一次最多 50 人。</p>
      <n-scrollbar style="max-height: 300px">
        <n-checkbox-group v-model:value="inviteSelected">
          <div class="space-y-1 pr-2">
            <n-checkbox
              v-for="friend in inviteCandidates"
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
      <p v-if="!inviteCandidates.length" class="py-6 text-center text-xs text-muted">没有可邀请的好友</p>
      <template #footer>
        <div class="flex justify-end gap-2">
          <n-button size="small" @click="inviteVisible = false">取消</n-button>
          <n-button
            size="small"
            type="primary"
            :loading="inviting"
            :disabled="!inviteSelected.length"
            @click="submitInvite"
          >
            邀请 ({{ inviteSelected.length }})
          </n-button>
        </div>
      </template>
    </n-modal>
  </section>
</template>
