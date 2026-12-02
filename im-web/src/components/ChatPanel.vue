<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, reactive, ref, watch } from 'vue'
import {
  NButton,
  NCheckbox,
  NCheckboxGroup,
  NEmpty,
  NInput,
  NModal,
  NPopconfirm,
  NPopover,
  NScrollbar,
  NTooltip,
  useMessage
} from 'naive-ui'
import { useAppStore } from '@/stores/app'
import { mockGroupMemberIds } from '@/mock/data'
import { formatDayDivider } from '@/utils/time'
import MessageBubble from './MessageBubble.vue'
import GroupMessageHistory from './GroupMessageHistory.vue'
import UserAvatar from './UserAvatar.vue'
import type { ChatMessage } from '@/types/chat'

interface GroupMember {
  id: string
  name: string
  userName?: string
  signature?: string
  online: boolean
  isOwner: boolean
  isSelf: boolean
}

const store = useAppStore()
const conversation = computed(() => store.activeConversation)
const isGroup = computed(() => conversation.value?.kind === 'group')
const message = useMessage()
const draft = ref('')
const scrollArea = ref<HTMLElement | null>(null)
const composerExpanded = ref(false)
const membersOpen = ref(false)
const selectedMember = ref<GroupMember | null>(null)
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

const headerStatus = computed(() => {
  if (!conversation.value) return ''
  if (conversation.value.kind === 'group') return '群聊'
  return store.isOnline(conversation.value.id) ? '在线' : '离线'
})

const groupInfo = computed(() =>
  store.groups.find((group) => group.id === conversation.value?.id) || null
)

const members = computed<GroupMember[]>(() => {
  if (!isGroup.value || !conversation.value) return []
  const groupId = conversation.value.id
  const ownerId = String(groupInfo.value?.ownerId || '')
  const selfId = String(store.currentUser?.id || '')

  // 优先使用 /group/members 接口返回的真实成员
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

  // 接口无数据时的本地推断兜底（离线/演示场景）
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

function memberSort(a: GroupMember, b: GroupMember) {
  const rank = (item: GroupMember) => (item.isOwner ? 0 : item.isSelf ? 1 : 2)
  return rank(a) - rank(b) || a.name.localeCompare(b.name, 'zh-CN')
}

// 是否群主（群主可改群信息、邀请成员、解散群）
const isOwner = computed(() => Boolean(groupInfo.value?.ownerId)
  && String(groupInfo.value?.ownerId) === String(store.currentUser?.id || ''))

// 消息发送者是否为群主（用于在消息气泡上标识身份）
function isMessageFromOwner(message: ChatMessage) {
  return isGroup.value && Boolean(groupInfo.value?.ownerId)
    && String(message.senderId) === String(groupInfo.value?.ownerId)
}

// ---------- 邀请成员 ----------
const inviteVisible = ref(false)
const inviteSelected = ref<string[]>([])
const inviting = ref(false)

// 可邀请的好友：排除已在群里的，且一次最多 50 人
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

// ---------- 群信息编辑 ----------
const settingsVisible = ref(false)
const savingGroup = ref(false)
const savingName = ref(false)
const savingNotice = ref(false)
const groupForm = reactive({
  name: '',
  notice: '',
  remarkNickName: '',
  remarkGroupName: ''
})

function openSettings() {
  if (!groupInfo.value) return
  groupForm.name = groupInfo.value.name || ''
  groupForm.notice = groupInfo.value.notice || ''
  groupForm.remarkNickName = groupInfo.value.remarkNickName || ''
  groupForm.remarkGroupName = groupInfo.value.remarkGroupName || ''
  settingsVisible.value = true
}

async function saveSettings() {
  if (!conversation.value) return
  savingGroup.value = true
  try {
    await store.updateGroup({
      id: conversation.value.id,
      remarkNickName: groupForm.remarkNickName,
      remarkGroupName: groupForm.remarkGroupName
    })
    message.success('个人群设置已保存')
  } catch (error) {
    message.error(error instanceof Error ? error.message : '保存失败')
  } finally {
    savingGroup.value = false
  }
}

async function saveGroupName() {
  if (!conversation.value || !isOwner.value || savingName.value) return
  savingName.value = true
  try {
    await store.editGroupName(conversation.value.id, groupForm.name)
    message.success('群名称已更新')
  } catch (error) {
    message.error(error instanceof Error ? error.message : '群名称更新失败')
  } finally {
    savingName.value = false
  }
}

async function saveGroupNotice() {
  if (!conversation.value || !isOwner.value || savingNotice.value) return
  savingNotice.value = true
  try {
    await store.editGroupNotice(conversation.value.id, groupForm.notice)
    message.success('群公告已更新')
  } catch (error) {
    message.error(error instanceof Error ? error.message : '群公告更新失败')
  } finally {
    savingNotice.value = false
  }
}

// ---------- 解散 / 退出 ----------
const leavingGroup = ref(false)

async function leaveGroup(action: 'quit' | 'dissolve') {
  if (!conversation.value) return
  leavingGroup.value = true
  try {
    if (action === 'dissolve') await store.dissolveGroup(conversation.value.id)
    else await store.quitGroup(conversation.value.id)
    message.success(action === 'dissolve' ? '群聊已解散' : '已退出群聊')
    settingsVisible.value = false
  } catch (error) {
    message.error(error instanceof Error ? error.message : '操作失败')
  } finally {
    leavingGroup.value = false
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
    settingsVisible.value = false
    readedVisible.value = false
    readedRequestVersion += 1
    readError.value = ''
    receiptRequested.value = false
    membersOpen.value = false
    selectedMember.value = null
    inviteSelected.value = []
    // 打开群聊时拉取真实成员列表；加载失败时回退到本地推断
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

function startChatWith(member: GroupMember) {
  store.openConversation(member.id)
  selectedMember.value = null
  membersOpen.value = false
}

function notReady(name: string) {
  message.info(`${name}功能将在后续版本开放`)
}
</script>

<template>
  <section class="flex h-full min-w-0 flex-1 flex-col bg-canvas">
    <template v-if="conversation">
      <header class="flex h-[64px] shrink-0 items-center justify-between border-b border-line bg-panel px-5">
        <div class="flex min-w-0 items-center gap-3">
          <UserAvatar
            :name="conversation.name"
            :id="conversation.id"
            :group="conversation.kind === 'group'"
            :online="conversation.kind === 'private' ? store.isOnline(conversation.id) : undefined"
            :size="38"
          />
          <div class="min-w-0">
            <div class="flex items-center gap-2">
              <h2 class="truncate text-[15px] font-semibold">{{ conversation.name }}</h2>
              <span v-if="conversation.pinned" class="i-lucide-pin text-xs text-brand" />
            </div>
            <p class="m-0 mt-0.5 text-xs text-muted">{{ headerStatus }}</p>
          </div>
        </div>
        <div class="flex items-center gap-1">
          <n-button v-if="isGroup" size="small" quaternary @click="historyVisible = true">
            <span class="i-lucide-history mr-1" />历史消息
          </n-button>
          <n-tooltip v-if="isGroup" trigger="hover">
            <template #trigger>
              <button
                class="icon-btn flex h-8 items-center gap-1.5 rounded-lg px-2 text-muted"
                :class="membersOpen ? 'bg-brand/10 text-brand' : ''"
                @click="membersOpen = !membersOpen"
              >
                <span class="i-lucide-users text-base" />
                <span class="text-[11px]">{{ members.length }}</span>
              </button>
            </template>
            {{ membersOpen ? '收起群成员' : '查看群成员' }}
          </n-tooltip>
          <n-tooltip v-if="isGroup && isOwner" trigger="hover">
            <template #trigger>
              <button class="icon-btn flex h-8 w-8 items-center justify-center text-base text-muted" @click="inviteVisible = true">
                <span class="i-lucide-user-plus" />
              </button>
            </template>
            邀请成员
          </n-tooltip>
          <n-tooltip v-if="isGroup" trigger="hover">
            <template #trigger>
              <button class="icon-btn flex h-8 w-8 items-center justify-center text-base text-muted" @click="openSettings">
                <span class="i-lucide-settings" />
              </button>
            </template>
            群设置
          </n-tooltip>
          <n-tooltip trigger="hover">
            <template #trigger>
              <button class="icon-btn flex h-8 w-8 items-center justify-center text-base text-muted" @click="notReady('搜索聊天记录')">
                <span class="i-lucide-search" />
              </button>
            </template>
            搜索聊天记录
          </n-tooltip>
          <n-tooltip trigger="hover">
            <template #trigger>
              <button class="icon-btn flex h-8 w-8 items-center justify-center text-base text-muted" @click="notReady('语音通话')">
                <span class="i-lucide-phone" />
              </button>
            </template>
            语音通话
          </n-tooltip>
          <n-tooltip trigger="hover">
            <template #trigger>
              <button class="icon-btn flex h-8 w-8 items-center justify-center text-base text-muted" @click="notReady('视频通话')">
                <span class="i-lucide-video" />
              </button>
            </template>
            视频通话
          </n-tooltip>
        </div>
      </header>

      <div class="flex min-h-0 flex-1">
        <div class="flex min-w-0 flex-1 flex-col">
          <div ref="scrollArea" class="min-h-0 flex-1 overflow-y-auto px-6 py-4">
            <div v-if="grouped.length" class="mx-auto flex max-w-[900px] flex-col">
              <template v-for="(entry, index) in grouped" :key="`${entry.message.id}-${index}`">
                <div v-if="entry.divider" class="my-4 flex justify-center">
                  <span class="rounded-full bg-soft px-3 py-1 text-[11px] text-muted">{{ entry.divider }}</span>
                </div>
                <MessageBubble
                  :message="entry.message"
                  :show-sender-name="conversation.kind === 'group' && entry.message.direction === 'in'"
                  :is-owner="isMessageFromOwner(entry.message)"
                  :show-receipt="isGroup"
                  @readed-users="showReadedUsers"
                />
              </template>
            </div>
            <n-empty v-else description="还没有消息，打个招呼吧" class="py-24" />
          </div>

          <footer class="shrink-0 border-t border-line bg-panel px-5 py-2.5">
            <div v-if="readError" class="mb-2 text-xs text-muted" role="alert">
              {{ readError }} <button class="text-brand" @click="markRead">重试同步已读</button>
            </div>
            <div class="mx-auto max-w-[900px]">
              <n-checkbox v-if="isGroup" v-model:checked="receiptRequested" size="small" class="mb-2">发送回执消息</n-checkbox>
              <div class="flex items-center gap-1">
                <n-popover trigger="click" placement="top-start" :width="248">
                  <template #trigger>
                    <button class="icon-btn flex h-7 w-7 items-center justify-center text-base text-muted">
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
                <button class="icon-btn flex h-7 w-7 items-center justify-center text-base text-muted" @click="notReady('发送图片')">
                  <span class="i-lucide-image" />
                </button>
                <button class="icon-btn flex h-7 w-7 items-center justify-center text-base text-muted" @click="notReady('发送文件')">
                  <span class="i-lucide-paperclip" />
                </button>

                <div class="ml-auto flex items-center gap-1.5">
                  <span v-if="composerExpanded" class="mr-1 hidden text-[11px] text-muted sm:inline">
                    Enter 发送 · Shift + Enter 换行
                  </span>
                  <n-tooltip trigger="hover">
                    <template #trigger>
                      <button
                        class="icon-btn flex h-7 w-7 items-center justify-center text-base text-muted"
                        @click="composerExpanded = !composerExpanded"
                      >
                        <span :class="composerExpanded ? 'i-lucide-chevron-down' : 'i-lucide-chevron-up'" />
                      </button>
                    </template>
                    {{ composerExpanded ? '收起输入区' : '展开输入区' }}
                  </n-tooltip>
                  <n-button size="small" type="primary" :disabled="!draft.trim()" @click="send">
                    <span class="i-lucide-send mr-1" />
                    发送
                  </n-button>
                </div>
              </div>

              <textarea
                v-model="draft"
                :rows="composerExpanded ? 3 : 2"
                class="mt-2 w-full resize-none rounded-lg border border-line bg-soft px-3 py-2 text-sm leading-relaxed text-ink outline-none transition focus:border-brand focus:bg-panel"
                :placeholder="`发送给 ${conversation.name}…`"
                @keydown="handleKeydown"
              />
            </div>
          </footer>
        </div>

        <transition name="fade">
          <aside v-if="isGroup && membersOpen" class="flex w-[224px] shrink-0 flex-col border-l border-line bg-panel">
            <div class="flex h-[52px] shrink-0 items-center justify-between border-b border-line px-4">
              <div>
                <h3 class="m-0 text-[13px] font-semibold">群成员</h3>
                <p class="m-0 text-[11px] text-muted">{{ members.length }} 位成员</p>
              </div>
              <button class="icon-btn flex h-7 w-7 items-center justify-center text-muted" @click="membersOpen = false">
                <span class="i-lucide-x text-base" />
              </button>
            </div>
            <n-scrollbar class="min-h-0 flex-1">
              <div class="space-y-1 px-2 py-2">
                <button
                  v-if="isOwner"
                  class="flex w-full items-center gap-2.5 rounded-lg border border-dashed border-line px-2 py-2 text-left text-muted transition hover:border-brand hover:text-brand"
                  @click="inviteVisible = true"
                >
                  <span class="flex h-8 w-8 items-center justify-center rounded-full bg-soft">
                    <span class="i-lucide-user-plus text-sm" />
                  </span>
                  <span class="text-xs">邀请好友入群</span>
                </button>
                <button
                  v-for="member in members"
                  :key="member.id"
                  class="flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-left transition hover:bg-soft"
                  @click="selectedMember = member"
                >
                  <UserAvatar :name="member.name" :id="member.id" :online="member.online" :size="32" />
                  <div class="min-w-0 flex-1">
                    <div class="flex items-center gap-1.5">
                      <span class="truncate text-xs font-medium">{{ member.name }}</span>
                      <span v-if="member.isOwner" class="shrink-0 rounded bg-brand/10 px-1 text-[10px] text-brand">群主</span>
                      <span v-else-if="member.isSelf" class="shrink-0 rounded bg-soft px-1 text-[10px] text-muted">我</span>
                    </div>
                    <p class="m-0 truncate text-[10px] text-muted">{{ member.userName ? `@${member.userName}` : member.id }}</p>
                  </div>
                </button>
              </div>
            </n-scrollbar>
          </aside>
        </transition>
      </div>
    </template>

    <div v-else class="flex h-full items-center justify-center">
      <n-empty description="选择一个会话开始聊天" />
    </div>

    <GroupMessageHistory v-if="isGroup && conversation" v-model:show="historyVisible" :group-id="conversation.id" @readed-users="showReadedUsers" />
    <n-modal v-model:show="readedVisible" preset="card" title="已读用户" class="w-[420px]">
      <p v-if="readedLoading" class="text-xs text-muted">正在加载…</p>
      <div v-else-if="readedError" role="alert">
        <p class="text-xs text-rose-500">{{ readedError }}</p>
        <n-button v-if="readedTarget" size="small" @click="showReadedUsers(readedTarget)">重试</n-button>
      </div>
      <n-scrollbar v-else-if="readedIds.length" style="max-height: 360px">
        <div v-for="id in readedIds" :key="id" class="flex items-center gap-3 py-2">
          <UserAvatar :name="store.friendName(id)" :id="id" :size="32" />
          <div><div class="text-sm">{{ members.find((item) => item.id === id)?.name || store.friendName(id) }}</div><div class="text-xs text-muted">ID {{ id }}</div></div>
        </div>
      </n-scrollbar>
      <n-empty v-else description="暂无已读用户" />
    </n-modal>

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
            <h3 class="m-0 truncate text-base font-semibold">{{ selectedMember.name }}</h3>
            <p class="m-0 mt-1 text-xs text-muted">
              {{ selectedMember.userName ? `@${selectedMember.userName}` : `ID ${selectedMember.id}` }}
            </p>
          </div>
        </div>
        <div class="mt-5 space-y-2.5 rounded-xl bg-soft px-4 py-3 text-xs">
          <div class="flex justify-between gap-4">
            <span class="text-muted">用户 ID</span>
            <span class="truncate font-medium">{{ selectedMember.id }}</span>
          </div>
          <div class="flex justify-between gap-4">
            <span class="text-muted">昵称</span>
            <span class="truncate font-medium">{{ selectedMember.name }}</span>
          </div>
          <div class="flex justify-between gap-4">
            <span class="text-muted">账号</span>
            <span class="truncate font-medium">{{ selectedMember.userName || '—' }}</span>
          </div>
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

    <!-- 邀请好友入群 -->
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
                <span>{{ friend.nickName }}</span>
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
            邀请（{{ inviteSelected.length }}）
          </n-button>
        </div>
      </template>
    </n-modal>

    <!-- 群设置 -->
    <n-modal v-model:show="settingsVisible" preset="card" title="群设置" class="w-[440px]">
      <div class="space-y-4">
        <div v-if="isOwner">
          <label class="mb-1.5 block text-xs font-medium text-muted">群名称</label>
          <div class="flex items-center gap-2">
            <n-input v-model:value="groupForm.name" :maxlength="64" placeholder="请输入群名称" />
            <n-button size="small" type="primary" :loading="savingName" :disabled="savingName || !groupForm.name.trim()" @click="saveGroupName">保存群名</n-button>
          </div>
        </div>
        <div v-if="isOwner">
          <label class="mb-1.5 block text-xs font-medium text-muted">群公告</label>
          <n-input v-model:value="groupForm.notice" type="textarea" :rows="3" :maxlength="1024" show-count placeholder="请输入群公告，留空可清除" />
          <div class="mt-2 flex justify-end">
            <n-button size="small" type="primary" :loading="savingNotice" :disabled="savingNotice" @click="saveGroupNotice">保存公告</n-button>
          </div>
        </div>
        <div>
          <label class="mb-1.5 block text-xs font-medium text-muted">我的群昵称</label>
          <n-input v-model:value="groupForm.remarkNickName" placeholder="我在群内显示的名称" />
        </div>
        <div>
          <label class="mb-1.5 block text-xs font-medium text-muted">群备注</label>
          <n-input v-model:value="groupForm.remarkGroupName" placeholder="我对这个群的备注" />
        </div>
        <div class="border-t border-line pt-3">
          <div class="mb-2 text-xs font-medium text-muted">群操作</div>
          <n-popconfirm
            v-if="isOwner"
            :show-icon="false"
            positive-text="确认解散"
            negative-text="取消"
            @positive-click="leaveGroup('dissolve')"
          >
            <template #trigger>
              <n-button size="small" type="error" quaternary :loading="leavingGroup">
                <span class="i-lucide-trash-2 mr-1" />
                解散群聊
              </n-button>
            </template>
            解散后所有成员将无法继续聊天，确认解散？
          </n-popconfirm>
          <n-popconfirm
            v-else
            :show-icon="false"
            positive-text="确认退出"
            negative-text="取消"
            @positive-click="leaveGroup('quit')"
          >
            <template #trigger>
              <n-button size="small" quaternary :loading="leavingGroup">
                <span class="i-lucide-log-out mr-1" />
                退出群聊
              </n-button>
            </template>
            退出后将不再收到该群消息，确认退出？
          </n-popconfirm>
        </div>
      </div>
      <template #footer>
        <div class="flex justify-end gap-2">
          <n-button size="small" @click="settingsVisible = false">关闭</n-button>
          <n-button size="small" type="primary" :loading="savingGroup" :disabled="savingGroup" @click="saveSettings">保存个人设置</n-button>
        </div>
      </template>
    </n-modal>
  </section>
</template>
