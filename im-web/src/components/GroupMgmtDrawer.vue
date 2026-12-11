<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { NButton, NModal, NPopconfirm, NScrollbar, useMessage } from 'naive-ui'
import { useAppStore } from '@/stores/app'
import type { GroupVO } from '@/types/api'
import QrCodeBox from './QrCodeBox.vue'
import UserAvatar from './UserAvatar.vue'

export interface GroupMemberItem {
  id: string
  name: string
  userName?: string
  signature?: string
  online: boolean
  isOwner: boolean
  isSelf: boolean
}

const props = defineProps<{
  groupId: string
  groupInfo: GroupVO | null
  members: GroupMemberItem[]
  isOwner: boolean
  muteAll: boolean
}>()

const emit = defineEmits<{
  close: []
  invite: []
  selectMember: [member: GroupMemberItem]
  'update:muteAll': [value: boolean]
}>()

const store = useAppStore()
const message = useMessage()

type GroupTab = 'members' | 'info' | 'perms'
const activeTab = ref<GroupTab>('members')
const memberSearch = ref('')

// Local UI state for role/mute/permission toggles (preview + persisted per session)
const adminIds = ref<Set<string>>(new Set())
const mutedIds = ref<Set<string>>(new Set())
const perms = reactive({
  joinApproval: true,
  adminOnlyEdit: true,
  allowAddFriend: true
})

const showQrModal = ref(false)
const savingName = ref(false)
const savingNotice = ref(false)
const savingPersonal = ref(false)
const leavingGroup = ref(false)
const noticeSavedTip = ref(false)

const form = reactive({
  name: '',
  notice: '',
  remarkNickName: '',
  remarkGroupName: ''
})

watch(
  () => props.groupInfo,
  (info) => {
    form.name = info?.name || ''
    form.notice = info?.notice || ''
    form.remarkNickName = info?.remarkNickName || ''
    form.remarkGroupName = info?.remarkGroupName || ''
  },
  { immediate: true }
)

const filteredMembers = computed(() => {
  const q = memberSearch.value.trim().toLowerCase()
  if (!q) return props.members
  return props.members.filter(
    (m) => m.name.toLowerCase().includes(q) || (m.userName || '').toLowerCase().includes(q)
  )
})

function toggleAdmin(id: string) {
  const next = new Set(adminIds.value)
  if (next.has(id)) next.delete(id)
  else next.add(id)
  adminIds.value = next
}

function toggleMute(id: string) {
  const next = new Set(mutedIds.value)
  if (next.has(id)) next.delete(id)
  else next.add(id)
  mutedIds.value = next
}

async function saveGroupName() {
  if (!props.isOwner || savingName.value) return
  savingName.value = true
  try {
    await store.editGroupName(props.groupId, form.name)
    message.success('群名称已更新')
  } catch (error) {
    message.error(error instanceof Error ? error.message : '群名称更新失败')
  } finally {
    savingName.value = false
  }
}

async function saveGroupNotice() {
  if (!props.isOwner || savingNotice.value) return
  savingNotice.value = true
  try {
    await store.editGroupNotice(props.groupId, form.notice)
    noticeSavedTip.value = true
    setTimeout(() => { noticeSavedTip.value = false }, 1800)
    message.success('群公告已发布并同步到群聊')
  } catch (error) {
    message.error(error instanceof Error ? error.message : '群公告更新失败')
  } finally {
    savingNotice.value = false
  }
}

async function savePersonalSettings() {
  if (savingPersonal.value) return
  savingPersonal.value = true
  try {
    await store.updateGroup({
      id: props.groupId,
      remarkNickName: form.remarkNickName,
      remarkGroupName: form.remarkGroupName
    })
    message.success('个人群设置已保存')
  } catch (error) {
    message.error(error instanceof Error ? error.message : '保存失败')
  } finally {
    savingPersonal.value = false
  }
}

async function leaveGroup(action: 'quit' | 'dissolve') {
  leavingGroup.value = true
  try {
    if (action === 'dissolve') await store.dissolveGroup(props.groupId)
    else await store.quitGroup(props.groupId)
    message.success(action === 'dissolve' ? '群聊已解散' : '已退出群聊')
    emit('close')
  } catch (error) {
    message.error(error instanceof Error ? error.message : '操作失败')
  } finally {
    leavingGroup.value = false
  }
}
</script>

<template>
  <aside class="flex h-full w-full shrink-0 flex-col border-l border-line bg-panel md:w-[372px]">
    <!-- Header + 3 Segmented Tabs -->
    <div class="shrink-0 space-y-3 border-b border-line px-5 pb-3 pt-4">
      <div class="flex items-center justify-between">
        <div class="flex items-center gap-2">
          <h3 class="m-0 text-sm font-bold text-ink">群聊管理</h3>
          <span
            class="rounded-full px-2 py-0.5 text-[11px] font-medium"
            :class="isOwner ? 'bg-brand text-white' : 'bg-brand-tint text-brand'"
          >
            {{ isOwner ? '群主视角' : '成员视角' }}
          </span>
        </div>
        <button
          class="flex h-7 w-7 items-center justify-center rounded-lg text-muted transition hover:bg-soft hover:text-ink"
          @click="emit('close')"
        >
          <span class="i-lucide-x text-base" />
        </button>
      </div>

      <div class="grid grid-cols-3 gap-1 rounded-xl bg-soft p-1 text-xs">
        <button
          v-for="tab in ([
            { key: 'members', label: '群成员' },
            { key: 'info', label: '资料与公告' },
            { key: 'perms', label: '权限设置' }
          ] as const)"
          :key="tab.key"
          class="rounded-lg py-1.5 transition"
          :class="
            activeTab === tab.key
              ? 'bg-brand font-semibold text-white shadow-sm'
              : 'font-medium text-muted hover:text-ink'
          "
          @click="activeTab = tab.key"
        >
          {{ tab.label }}
        </button>
      </div>
    </div>

    <!-- Body -->
    <n-scrollbar class="min-h-0 flex-1">
      <div class="p-5">
        <!-- TAB 1: MEMBERS -->
        <div v-if="activeTab === 'members'" class="space-y-4">
          <div class="flex items-center gap-2">
            <input
              v-model="memberSearch"
              type="text"
              placeholder="搜索群成员..."
              class="flex-1 rounded-xl border border-line bg-soft px-3 py-1.5 text-xs text-ink placeholder-muted outline-none focus:border-brand"
            >
            <button
              v-if="isOwner"
              class="shrink-0 rounded-xl bg-brand px-3 py-1.5 text-xs font-medium text-white shadow-sm transition hover:opacity-95"
              @click="emit('invite')"
            >
              + 邀请成员
            </button>
          </div>

          <div class="space-y-2">
            <div
              v-for="m in filteredMembers"
              :key="m.id"
              class="flex items-center justify-between gap-2 rounded-xl border border-line/70 p-2.5 transition hover:bg-soft/70"
            >
              <button
                class="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                @click="emit('selectMember', m)"
              >
                <UserAvatar :name="m.name" :id="m.id" :online="m.online" :size="36" rounded="full" />
                <div class="min-w-0">
                  <div class="flex flex-wrap items-center gap-1.5">
                    <span class="truncate text-xs font-semibold text-ink">
                      {{ m.name }}{{ m.isSelf ? ' (我)' : '' }}
                    </span>
                    <span
                      v-if="m.isOwner"
                      class="rounded bg-brand px-1.5 py-0.5 text-[10px] font-medium leading-none text-white"
                    >
                      群主
                    </span>
                    <span
                      v-else-if="adminIds.has(m.id)"
                      class="rounded bg-brand-tint px-1.5 py-0.5 text-[10px] font-medium leading-none text-brand"
                    >
                      管理员
                    </span>
                    <span
                      v-if="mutedIds.has(m.id)"
                      class="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-medium leading-none text-amber-600"
                    >
                      已禁言
                    </span>
                  </div>
                  <div class="mt-0.5 truncate text-[11px] text-muted">
                    {{ m.online ? '在线' : '离线' }}{{ m.userName ? ` · @${m.userName}` : '' }}
                  </div>
                </div>
              </button>

              <div v-if="isOwner && !m.isOwner" class="flex shrink-0 items-center gap-1.5 text-[11px]">
                <button
                  class="rounded-lg bg-soft px-2 py-1 text-muted transition hover:text-ink"
                  @click="toggleAdmin(m.id)"
                >
                  {{ adminIds.has(m.id) ? '取消管理' : '设为管理' }}
                </button>
                <button
                  class="rounded-lg px-2 py-1 transition"
                  :class="
                    mutedIds.has(m.id)
                      ? 'bg-amber-500/15 text-amber-600'
                      : 'bg-soft text-muted hover:text-ink'
                  "
                  @click="toggleMute(m.id)"
                >
                  {{ mutedIds.has(m.id) ? '解禁' : '禁言' }}
                </button>
              </div>
            </div>
          </div>
        </div>

        <!-- TAB 2: INFO & NOTICE -->
        <div v-else-if="activeTab === 'info'" class="space-y-4 text-xs">
          <div class="flex items-center gap-3.5 border-b border-line pb-4">
            <UserAvatar
              :name="groupInfo?.showGroupName || groupInfo?.name || '群'"
              :id="groupId"
              :group="true"
              :size="54"
            />
            <div class="min-w-0 flex-1 space-y-1.5">
              <label class="text-muted">群聊名称</label>
              <div class="flex items-center gap-2">
                <input
                  v-model="form.name"
                  :disabled="!isOwner"
                  maxlength="64"
                  class="w-full rounded-xl border border-line bg-soft px-3 py-1.5 text-xs font-semibold text-ink outline-none focus:border-brand focus:bg-panel disabled:opacity-70"
                >
                <button
                  v-if="isOwner"
                  :disabled="savingName || !form.name.trim()"
                  class="shrink-0 rounded-xl bg-brand px-3 py-1.5 font-medium text-white transition hover:opacity-95 disabled:opacity-50"
                  @click="saveGroupName"
                >
                  保存
                </button>
              </div>
            </div>
          </div>

          <div class="space-y-2">
            <div class="flex items-center justify-between">
              <label class="font-semibold text-ink">群公告</label>
              <span v-if="noticeSavedTip" class="font-medium text-emerald-600">✓ 已发布并同步到群聊</span>
            </div>
            <textarea
              v-model="form.notice"
              :disabled="!isOwner"
              rows="4"
              maxlength="1024"
              placeholder="暂无群公告"
              class="w-full resize-none rounded-xl border border-line bg-soft p-3 leading-relaxed text-ink outline-none focus:border-brand focus:bg-panel disabled:opacity-70"
            />
            <button
              v-if="isOwner"
              :disabled="savingNotice"
              class="w-full rounded-xl bg-brand py-2 font-semibold text-white shadow-sm transition hover:opacity-95 disabled:opacity-60"
              @click="saveGroupNotice"
            >
              {{ savingNotice ? '发布中…' : '发布群公告并同步' }}
            </button>
          </div>

          <div class="space-y-3 border-t border-line pt-4">
            <div class="space-y-1">
              <label class="text-muted">我在本群的昵称</label>
              <input
                v-model="form.remarkNickName"
                placeholder="我在群内显示的名称"
                class="w-full rounded-xl border border-line bg-soft px-3 py-2 text-ink outline-none focus:border-brand focus:bg-panel"
              >
            </div>
            <div class="space-y-1">
              <label class="text-muted">群聊备注</label>
              <input
                v-model="form.remarkGroupName"
                placeholder="我对这个群的备注"
                class="w-full rounded-xl border border-line bg-soft px-3 py-2 text-ink outline-none focus:border-brand focus:bg-panel"
              >
            </div>
            <button
              :disabled="savingPersonal"
              class="w-full rounded-xl bg-brand-tint py-2 font-semibold text-brand transition hover:opacity-90 disabled:opacity-60"
              @click="savePersonalSettings"
            >
              {{ savingPersonal ? '保存中…' : '保存个人群设置' }}
            </button>
          </div>

          <div class="flex items-center justify-between rounded-xl border border-line bg-soft/60 p-3.5">
            <div>
              <div class="font-semibold text-ink">群聊二维码</div>
              <div class="mt-0.5 text-[11px] text-muted">扫码可申请加入本群</div>
            </div>
            <button
              class="rounded-lg bg-brand-tint px-3 py-1.5 font-medium text-brand transition hover:opacity-90"
              @click="showQrModal = true"
            >
              查看二维码
            </button>
          </div>
        </div>

        <!-- TAB 3: PERMISSIONS -->
        <div v-else class="space-y-4">
          <div class="divide-y divide-line">
            <div class="flex items-center justify-between gap-3 py-3">
              <div>
                <div class="text-xs font-semibold text-ink">入群审批</div>
                <div class="mt-0.5 text-[11px] text-muted">新成员扫码或受邀入群需群主/管理员确认</div>
              </div>
              <button
                class="flex h-5 w-10 shrink-0 rounded-full p-0.5 transition"
                :class="perms.joinApproval ? 'justify-end bg-brand' : 'justify-start bg-slate-300 dark:bg-slate-700'"
                @click="perms.joinApproval = !perms.joinApproval"
              >
                <span class="h-4 w-4 rounded-full bg-white shadow" />
              </button>
            </div>

            <div class="flex items-center justify-between gap-3 py-3">
              <div>
                <div class="text-xs font-semibold text-ink">仅群主/管理员可修改群资料</div>
                <div class="mt-0.5 text-[11px] text-muted">防止普通成员随意更改群名与群公告</div>
              </div>
              <button
                class="flex h-5 w-10 shrink-0 rounded-full p-0.5 transition"
                :class="perms.adminOnlyEdit ? 'justify-end bg-brand' : 'justify-start bg-slate-300 dark:bg-slate-700'"
                @click="perms.adminOnlyEdit = !perms.adminOnlyEdit"
              >
                <span class="h-4 w-4 rounded-full bg-white shadow" />
              </button>
            </div>

            <div class="flex items-center justify-between gap-3 py-3">
              <div>
                <div class="text-xs font-semibold text-ink">全员禁言</div>
                <div class="mt-0.5 text-[11px] text-muted">开启后仅群主和管理员可发送消息</div>
              </div>
              <button
                class="flex h-5 w-10 shrink-0 rounded-full p-0.5 transition"
                :class="muteAll ? 'justify-end bg-brand' : 'justify-start bg-slate-300 dark:bg-slate-700'"
                @click="emit('update:muteAll', !muteAll)"
              >
                <span class="h-4 w-4 rounded-full bg-white shadow" />
              </button>
            </div>

            <div class="flex items-center justify-between gap-3 py-3">
              <div>
                <div class="text-xs font-semibold text-ink">允许群成员互加好友</div>
                <div class="mt-0.5 text-[11px] text-muted">关闭后成员无法通过群聊直接添加彼此</div>
              </div>
              <button
                class="flex h-5 w-10 shrink-0 rounded-full p-0.5 transition"
                :class="perms.allowAddFriend ? 'justify-end bg-brand' : 'justify-start bg-slate-300 dark:bg-slate-700'"
                @click="perms.allowAddFriend = !perms.allowAddFriend"
              >
                <span class="h-4 w-4 rounded-full bg-white shadow" />
              </button>
            </div>
          </div>

          <div class="space-y-2 pt-2 text-xs">
            <button
              v-if="isOwner"
              class="w-full rounded-xl border border-line py-2 font-medium text-ink transition hover:bg-soft"
              @click="message.info('群主管理权转让功能即将开放')"
            >
              转让群主管理权
            </button>

            <n-popconfirm
              v-if="isOwner"
              :show-icon="false"
              positive-text="确认解散"
              negative-text="取消"
              @positive-click="leaveGroup('dissolve')"
            >
              <template #trigger>
                <button
                  :disabled="leavingGroup"
                  class="w-full rounded-xl bg-rose-50 py-2 font-semibold text-rose-600 transition hover:bg-rose-100 dark:bg-rose-500/15 dark:text-rose-400"
                >
                  解散该群聊
                </button>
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
                <button
                  :disabled="leavingGroup"
                  class="w-full rounded-xl bg-rose-50 py-2 font-semibold text-rose-600 transition hover:bg-rose-100 dark:bg-rose-500/15 dark:text-rose-400"
                >
                  退出群聊
                </button>
              </template>
              退出后将不再收到该群消息，确认退出？
            </n-popconfirm>
          </div>
        </div>
      </div>
    </n-scrollbar>

    <!-- Group QR Modal -->
    <n-modal v-model:show="showQrModal" preset="card" title="群聊二维码" class="w-[360px]">
      <div class="space-y-4 py-2 text-center">
        <div class="text-sm font-bold text-ink">{{ groupInfo?.showGroupName || groupInfo?.name }}</div>
        <QrCodeBox :size="190" />
        <p class="m-0 text-xs text-muted">使用 Law Chat 扫一扫，加入该群聊</p>
      </div>
      <template #footer>
        <div class="flex justify-end">
          <n-button size="small" type="primary" @click="showQrModal = false">完成</n-button>
        </div>
      </template>
    </n-modal>
  </aside>
</template>
