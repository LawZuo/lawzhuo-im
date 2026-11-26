<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { NButton, NEmpty, NModal, NPopover, NScrollbar, NTooltip, useMessage } from 'naive-ui'
import { useAppStore } from '@/stores/app'
import { mockGroupMemberIds } from '@/mock/data'
import { formatDayDivider } from '@/utils/time'
import MessageBubble from './MessageBubble.vue'
import UserAvatar from './UserAvatar.vue'
import type { ChatMessage } from '@/types/chat'

interface GroupMember {
  userId: string
  name: string
  userName?: string
  signature?: string
  online: boolean
  isOwner: boolean
  isSelf: boolean
}

const store = useAppStore()
const message = useMessage()
const draft = ref('')
const scrollArea = ref<HTMLElement | null>(null)
const composerExpanded = ref(false)
const membersOpen = ref(false)
const selectedMember = ref<GroupMember | null>(null)

const emojis = ['😀', '😂', '🥰', '😎', '🤔', '👍', '👏', '🙏', '🎉', '🔥', '💪', '👌', '❤️', '🌈', '☕', '✨']

const conversation = computed(() => store.activeConversation)
const isGroup = computed(() => conversation.value?.kind === 'group')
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
  const ids = new Set<string>()
  if (groupInfo.value?.ownerId) ids.add(String(groupInfo.value.ownerId))
  if (store.useMock) {
    for (const id of mockGroupMemberIds[groupId] || []) ids.add(id)
  }
  for (const item of store.activeMessages) {
    if (item.senderId && item.senderId !== 'system') ids.add(item.senderId)
  }
  if (store.currentUser?.userId) ids.add(String(store.currentUser.userId))

  return [...ids]
    .map((id) => {
      const info = store.userInfo(id)
      return {
        userId: id,
        name: store.friendName(id),
        userName: info?.userName,
        signature: info?.signature,
        online: store.isOnline(id),
        isOwner: String(groupInfo.value?.ownerId || '') === id,
        isSelf: String(store.currentUser?.userId || '') === id
      }
    })
    .sort((a, b) => {
      const rank = (item: GroupMember) => (item.isOwner ? 0 : item.isSelf ? 1 : 2)
      return rank(a) - rank(b) || a.name.localeCompare(b.name, 'zh-CN')
    })
})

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
  () => {
    membersOpen.value = false
    selectedMember.value = null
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
    await store.sendText(content)
    scrollToBottom()
  } catch (error) {
    draft.value = content
    message.error(error instanceof Error ? error.message : '发送失败')
  }
}

function startChatWith(member: GroupMember) {
  store.openConversation(member.userId)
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
                />
              </template>
            </div>
            <n-empty v-else description="还没有消息，打个招呼吧" class="py-24" />
          </div>

          <footer class="shrink-0 border-t border-line bg-panel px-5 py-2.5">
            <div class="mx-auto max-w-[900px]">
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
              <div class="px-2 py-2">
                <button
                  v-for="member in members"
                  :key="member.userId"
                  class="flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-left transition hover:bg-soft"
                  @click="selectedMember = member"
                >
                  <UserAvatar :name="member.name" :id="member.userId" :online="member.online" :size="32" />
                  <div class="min-w-0 flex-1">
                    <div class="flex items-center gap-1.5">
                      <span class="truncate text-xs font-medium">{{ member.name }}</span>
                      <span v-if="member.isOwner" class="shrink-0 rounded bg-brand/10 px-1 text-[10px] text-brand">群主</span>
                      <span v-else-if="member.isSelf" class="shrink-0 rounded bg-soft px-1 text-[10px] text-muted">我</span>
                    </div>
                    <p class="m-0 truncate text-[10px] text-muted">{{ member.userName ? `@${member.userName}` : member.userId }}</p>
                  </div>
                </button>
              </div>
            </n-scrollbar>
            <p class="m-0 shrink-0 border-t border-line px-4 py-2.5 text-[10px] leading-4 text-muted">
              后端暂无群成员查询接口，列表由群主、本人及会话中发过言的成员组成。
            </p>
          </aside>
        </transition>
      </div>
    </template>

    <div v-else class="flex h-full items-center justify-center">
      <n-empty description="选择一个会话开始聊天" />
    </div>

    <n-modal v-model:show="memberModalVisible" preset="card" title="成员资料" class="w-[380px]">
      <template v-if="selectedMember">
        <div class="flex items-center gap-4">
          <UserAvatar
            :name="selectedMember.name"
            :id="selectedMember.userId"
            :online="selectedMember.online"
            :size="56"
          />
          <div class="min-w-0">
            <h3 class="m-0 truncate text-base font-semibold">{{ selectedMember.name }}</h3>
            <p class="m-0 mt-1 text-xs text-muted">
              {{ selectedMember.userName ? `@${selectedMember.userName}` : `ID ${selectedMember.userId}` }}
            </p>
          </div>
        </div>
        <div class="mt-5 space-y-2.5 rounded-xl bg-soft px-4 py-3 text-xs">
          <div class="flex justify-between gap-4">
            <span class="text-muted">用户 ID</span>
            <span class="truncate font-medium">{{ selectedMember.userId }}</span>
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
  </section>
</template>
