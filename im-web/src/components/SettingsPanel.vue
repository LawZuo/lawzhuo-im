<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { NButton, NModal, NScrollbar, NSlider, NSwitch, useMessage } from 'naive-ui'
import { api, API_BASE_URL } from '@/api'
import { themePresets, useAppStore } from '@/stores/app'
import { MAX_FILE_NAME_LENGTH, MAX_UPLOAD_SIZE } from '@/utils/message'
import QrCodeBox from './QrCodeBox.vue'
import UserAvatar from './UserAvatar.vue'

const store = useAppStore()
const message = useMessage()
const router = useRouter()

type MeSection = 'profile' | 'notifications' | 'privacy' | 'appearance'
type PresenceStatus = 'online' | 'busy' | 'away' | 'invisible'

const activeSection = ref<MeSection>('profile')
const myStatus = ref<PresenceStatus>('online')
const showQrCard = ref(false)
const avatarInput = ref<HTMLInputElement | null>(null)
const uploadingAvatar = ref(false)
const savingProfile = ref(false)

const profileForm = reactive({
  nickName: store.currentUser?.nickName || '',
  signature: store.currentUser?.signature || '',
  headImage: store.currentUser?.headImage || '',
  headImageThumb: store.currentUser?.headImageThumb || ''
})

const toggles = reactive({
  notifyAlert: true,
  notifySound: true,
  notifyPreview: true,
  dnd: false,
  friendVerify: true,
  allowSearchId: true
})

const statusMeta: Record<PresenceStatus, { label: string; dot: string }> = {
  online: { label: '在线', dot: 'bg-emerald-500' },
  busy: { label: '忙碌', dot: 'bg-rose-500' },
  away: { label: '离开', dot: 'bg-amber-400' },
  invisible: { label: '隐身', dot: 'bg-slate-400' }
}

const darkProxy = computed({
  get: () => store.dark,
  set: (value: boolean) => { store.dark = value }
})

const fontProxy = computed({
  get: () => store.fontScale,
  set: (value: number) => store.setFontScale(value)
})

const wsStatusText = computed(() => ({
  online: '已连接',
  connecting: '连接中',
  offline: '未连接'
}[store.socketStatus]))

function logout() {
  store.logout()
  void router.replace('/login')
}

async function saveProfile() {
  if (uploadingAvatar.value || savingProfile.value) return
  savingProfile.value = true
  try {
    await store.updateProfile({ ...profileForm, signature: profileForm.signature.trim() })
    message.success('个人资料已保存')
  } catch (error) {
    message.error(error instanceof Error ? error.message : '个人资料保存失败，请重试')
  } finally {
    savingProfile.value = false
  }
}

async function onAvatarChange(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file || uploadingAvatar.value || savingProfile.value) return
  if (!file.type.startsWith('image/')) {
    message.warning('请选择图片文件')
    return
  }
  if (!file.size) {
    message.warning('图片文件不能为空')
    return
  }
  if (file.size > MAX_UPLOAD_SIZE) {
    message.warning('图片大小不能超过 20MB')
    return
  }
  if (file.name.length > MAX_FILE_NAME_LENGTH) {
    message.warning(`文件名长度不能超过 ${MAX_FILE_NAME_LENGTH} 个字符`)
    return
  }
  const user = store.currentUser
  uploadingAvatar.value = true
  try {
    const image = await api.user.uploadAvatar(file)
    if (store.currentUser !== user) return
    if (!image.originUrl || !image.thumbUrl) throw new Error('上传结果缺少图片地址，请重试')
    profileForm.headImage = image.originUrl
    profileForm.headImageThumb = image.thumbUrl
    if (user) {
      user.headImage = image.originUrl
      user.headImageThumb = image.thumbUrl
    }
    message.success('头像已更新')
  } catch (error) {
    message.error(error instanceof Error ? error.message : '头像上传失败，请重试')
  } finally {
    uploadingAvatar.value = false
  }
}

function onColorInput(event: Event) {
  const target = event.target as HTMLInputElement
  store.setBrandColor(target.value)
}

function resetAppearance() {
  store.setBrandColor('#2f6bff')
  store.dark = false
  store.setFontScale(1)
  message.success('外观已恢复 Law Blue (#2f6bff) 默认')
}

function reconnect() {
  store.connectSocket()
  message.info('正在重新连接…')
}
</script>

<template>
  <div class="flex h-full min-w-0 flex-1 bg-panel">
    <!-- Left Me Sub-Sidebar -->
    <aside class="flex h-full w-64 shrink-0 flex-col border-r border-line bg-soft/70 dark:bg-slate-900/60">
      <div class="space-y-3 border-b border-line p-4">
        <div class="flex items-center gap-3">
          <div class="relative shrink-0">
            <UserAvatar :name="store.currentUser?.nickName" :id="store.currentUser?.id" :size="48" />
            <span
              class="absolute -bottom-0.5 -right-0.5 h-3.5 w-3.5 rounded-full ring-2 ring-panel"
              :class="statusMeta[myStatus].dot"
            />
          </div>
          <div class="min-w-0 flex-1">
            <div class="truncate text-sm font-bold text-ink">{{ store.currentUser?.nickName || '未登录' }}</div>
            <div class="truncate font-mono text-[11px] text-muted">
              LawID: {{ store.currentUser?.userName || store.currentUser?.id || '-' }}
            </div>
          </div>
          <button
            class="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-brand-tint text-brand transition hover:opacity-90"
            title="我的二维码名片"
            @click="showQrCard = true"
          >
            <span class="i-lucide-qr-code text-sm" />
          </button>
        </div>

        <!-- 4 Status Switcher -->
        <div class="grid grid-cols-2 gap-1.5 text-xs">
          <button
            v-for="(meta, key) in statusMeta"
            :key="key"
            class="flex items-center justify-center gap-1.5 rounded-lg border px-2 py-1 font-medium transition"
            :class="
              myStatus === key
                ? 'border-brand bg-brand-tint text-brand'
                : 'border-line bg-panel text-muted hover:text-ink'
            "
            @click="myStatus = key"
          >
            <span class="h-2 w-2 rounded-full" :class="meta.dot" />
            <span>{{ meta.label }}</span>
          </button>
        </div>
      </div>

      <!-- 4 Navigation Items -->
      <nav class="flex-1 space-y-1 p-2.5">
        <button
          v-for="nav in ([
            { key: 'profile', icon: 'i-lucide-user', label: '个人资料' },
            { key: 'notifications', icon: 'i-lucide-bell', label: '消息与通知' },
            { key: 'privacy', icon: 'i-lucide-shield-check', label: '隐私与安全' },
            { key: 'appearance', icon: 'i-lucide-palette', label: '外观与通用' }
          ] as const)"
          :key="nav.key"
          class="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-xs transition"
          :class="
            activeSection === nav.key
              ? 'bg-brand-tint font-semibold text-brand'
              : 'font-medium text-muted hover:bg-slate-200/50 hover:text-ink dark:hover:bg-slate-800/60'
          "
          @click="activeSection = nav.key"
        >
          <span :class="nav.icon" class="text-sm" />
          <span>{{ nav.label }}</span>
        </button>
      </nav>

      <!-- Bottom Logout -->
      <div class="border-t border-line p-3">
        <button
          class="w-full rounded-xl bg-rose-50 py-2 text-xs font-medium text-rose-600 transition hover:bg-rose-100 dark:bg-rose-500/15 dark:text-rose-400"
          @click="logout"
        >
          退出登录
        </button>
      </div>
    </aside>

    <!-- Right Detail Panel -->
    <n-scrollbar class="min-h-0 flex-1 bg-panel">
      <div class="max-w-xl p-6 sm:p-8">
        <!-- SECTION 1: PROFILE -->
        <div v-if="activeSection === 'profile'" class="space-y-5">
          <div class="flex items-center justify-between border-b border-line pb-4">
            <div>
              <h2 class="m-0 text-base font-bold text-ink">个人资料</h2>
              <p class="m-0 mt-0.5 text-xs text-muted">管理你的 Law Chat 个人资料与名片</p>
            </div>
            <button
              class="rounded-xl bg-brand px-3.5 py-1.5 text-xs font-medium text-white shadow-sm transition hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-50"
              :disabled="uploadingAvatar || savingProfile"
              @click="saveProfile"
            >
              {{ savingProfile ? '保存中…' : '保存修改' }}
            </button>
          </div>

          <div class="flex items-center gap-4 rounded-2xl border border-line bg-soft/60 p-4">
            <button
              type="button"
              class="shrink-0 rounded-2xl transition hover:opacity-80 disabled:cursor-wait disabled:opacity-50"
              aria-label="上传头像"
              :disabled="uploadingAvatar || savingProfile"
              @click="avatarInput?.click()"
            >
              <UserAvatar
                :name="profileForm.nickName"
                :id="store.currentUser?.id"
                :src="profileForm.headImageThumb || profileForm.headImage"
                :size="64"
              />
            </button>
            <div class="space-y-1.5 text-xs">
              <n-button size="small" :loading="uploadingAvatar" :disabled="savingProfile" @click="avatarInput?.click()">
                {{ uploadingAvatar ? '上传中…' : '上传头像' }}
              </n-button>
              <p class="m-0 text-muted">选择图片上传，上传后立即生效</p>
            </div>
            <input ref="avatarInput" type="file" accept="image/*" class="hidden" @change="onAvatarChange">
          </div>

          <div class="grid grid-cols-1 gap-4 text-xs sm:grid-cols-2">
            <div class="space-y-1.5">
              <label class="font-medium text-muted">昵称</label>
              <input
                v-model="profileForm.nickName"
                maxlength="20"
                :disabled="savingProfile"
                type="text"
                class="w-full rounded-xl border border-line bg-soft px-3 py-2 text-ink outline-none focus:border-brand focus:bg-panel"
              >
            </div>
            <div class="space-y-1.5">
              <label class="font-medium text-muted">LawID</label>
              <input
                :value="store.currentUser?.userName || store.currentUser?.id || '-'"
                readonly
                class="w-full rounded-xl border border-line bg-soft/60 px-3 py-2 font-mono text-muted outline-none"
              >
            </div>
            <div class="space-y-1.5 sm:col-span-2">
              <label class="font-medium text-muted">个性签名</label>
              <input
                v-model="profileForm.signature"
                maxlength="128"
                :disabled="savingProfile"
                type="text"
                class="w-full rounded-xl border border-line bg-soft px-3 py-2 text-ink outline-none focus:border-brand focus:bg-panel"
              >
            </div>
          </div>

          <div class="flex items-center justify-between rounded-2xl border border-line bg-soft/60 p-4 text-xs">
            <div>
              <div class="font-semibold text-ink">Law Chat 二维码名片</div>
              <div class="mt-0.5 text-muted">好友扫码即可快速添加你</div>
            </div>
            <button
              class="rounded-xl bg-brand-tint px-3.5 py-1.5 font-medium text-brand transition hover:opacity-90"
              @click="showQrCard = true"
            >
              查看名片
            </button>
          </div>
        </div>

        <!-- SECTION 2: NOTIFICATIONS -->
        <div v-else-if="activeSection === 'notifications'" class="space-y-2">
          <h2 class="m-0 border-b border-line pb-3 text-base font-bold text-ink">消息与通知</h2>
          <div class="divide-y divide-line">
            <div class="flex items-center justify-between gap-4 py-3.5">
              <div>
                <div class="text-xs font-semibold text-ink">新消息桌面通知</div>
                <div class="mt-0.5 text-xs text-muted">收到私聊或群消息时在系统右上角弹出提醒</div>
              </div>
              <n-switch v-model:value="toggles.notifyAlert" />
            </div>
            <div class="flex items-center justify-between gap-4 py-3.5">
              <div>
                <div class="text-xs font-semibold text-ink">消息提示音</div>
                <div class="mt-0.5 text-xs text-muted">收到新消息时播放提示音</div>
              </div>
              <n-switch v-model:value="toggles.notifySound" />
            </div>
            <div class="flex items-center justify-between gap-4 py-3.5">
              <div>
                <div class="text-xs font-semibold text-ink">通知显示消息详情</div>
                <div class="mt-0.5 text-xs text-muted">关闭后仅显示「你有一条新消息」</div>
              </div>
              <n-switch v-model:value="toggles.notifyPreview" />
            </div>
            <div class="flex items-center justify-between gap-4 py-3.5">
              <div>
                <div class="text-xs font-semibold text-ink">夜间免打扰 (23:00 - 08:00)</div>
                <div class="mt-0.5 text-xs text-muted">开启后仅保留角标不弹窗</div>
              </div>
              <n-switch v-model:value="toggles.dnd" />
            </div>
          </div>
        </div>

        <!-- SECTION 3: PRIVACY & CONNECTION -->
        <div v-else-if="activeSection === 'privacy'" class="space-y-6">
          <div class="space-y-2">
            <h2 class="m-0 border-b border-line pb-3 text-base font-bold text-ink">隐私与安全</h2>
            <div class="divide-y divide-line">
              <div class="flex items-center justify-between gap-4 py-3.5">
                <div>
                  <div class="text-xs font-semibold text-ink">加我为好友时需要验证</div>
                  <div class="mt-0.5 text-xs text-muted">开启后陌生人需经你同意</div>
                </div>
                <n-switch v-model:value="toggles.friendVerify" />
              </div>
              <div class="flex items-center justify-between gap-4 py-3.5">
                <div>
                  <div class="text-xs font-semibold text-ink">允许通过 LawID 搜索到我</div>
                  <div class="mt-0.5 text-xs text-muted">关闭后他人无法直接搜索你的账号</div>
                </div>
                <n-switch v-model:value="toggles.allowSearchId" />
              </div>
            </div>
          </div>

          <div class="rounded-2xl border border-line bg-soft/60 p-4 text-xs">
            <div class="mb-3 flex items-center justify-between">
              <span class="font-semibold text-ink">实时连接状态</span>
              <n-button size="tiny" secondary @click="reconnect">重新连接</n-button>
            </div>
            <div class="grid grid-cols-2 gap-3">
              <div>
                <div class="text-muted">运行模式</div>
                <div class="mt-1 font-medium text-ink">{{ store.useMock ? '演示模式' : '真实后端' }}</div>
              </div>
              <div>
                <div class="text-muted">WebSocket</div>
                <div class="mt-1 font-medium" :class="store.socketStatus === 'online' ? 'text-emerald-500' : 'text-muted'">
                  {{ wsStatusText }}
                </div>
              </div>
              <div>
                <div class="text-muted">HTTP 地址</div>
                <div class="mt-1 break-all font-mono text-[11px] text-ink">{{ API_BASE_URL || '/api (19090)' }}</div>
              </div>
              <div>
                <div class="text-muted">WS 路径</div>
                <div class="mt-1 font-mono text-[11px] text-ink">/im</div>
              </div>
            </div>
            <p v-if="store.connectionNotice" class="mb-0 mt-3 rounded-lg bg-amber-500/10 px-3 py-2 text-amber-600">
              {{ store.connectionNotice }}
            </p>
          </div>
        </div>

        <!-- SECTION 4: APPEARANCE -->
        <div v-else class="space-y-5">
          <div class="flex items-center justify-between border-b border-line pb-3">
            <h2 class="m-0 text-base font-bold text-ink">外观与通用</h2>
            <button class="text-xs font-medium text-brand hover:underline" @click="resetAppearance">
              恢复默认
            </button>
          </div>

          <div class="flex items-center justify-between rounded-xl border border-brand/20 bg-brand-tint p-3.5 text-xs">
            <div>
              <div class="font-semibold text-ink">当前 Law Chat 品牌主题色</div>
              <div class="mt-0.5 font-mono text-brand">{{ store.brandColor }} · Law Blue</div>
            </div>
            <span class="h-8 w-8 rounded-xl shadow-sm" :style="{ backgroundColor: store.brandColor }" />
          </div>

          <div class="space-y-2.5">
            <div class="text-xs font-semibold text-ink">切换主题色</div>
            <div class="flex flex-wrap items-center gap-2">
              <button
                v-for="preset in themePresets"
                :key="preset.value"
                class="flex items-center gap-2 rounded-xl border px-2.5 py-1.5 text-xs transition"
                :class="
                  store.brandColor.toLowerCase() === preset.value.toLowerCase()
                    ? 'border-brand bg-brand-tint font-medium text-brand'
                    : 'border-line text-muted hover:border-brand/50'
                "
                @click="store.setBrandColor(preset.value)"
              >
                <span class="h-3.5 w-3.5 rounded-full" :style="{ backgroundColor: preset.value }" />
                <span>{{ preset.name }}</span>
              </button>
              <label class="flex cursor-pointer items-center gap-1.5 rounded-xl border border-line px-2.5 py-1.5 text-xs text-muted">
                <input
                  type="color"
                  class="h-4 w-5 cursor-pointer border-0 bg-transparent p-0"
                  :value="store.brandColor"
                  @input="onColorInput"
                >
                <span>自定义</span>
              </label>
            </div>
          </div>

          <div class="flex items-center justify-between border-y border-line py-4">
            <div>
              <div class="text-xs font-semibold text-ink">深色模式</div>
              <div class="mt-0.5 text-xs text-muted">切换到深色画布 (#0f172a)，夜间阅读更护眼</div>
            </div>
            <n-switch v-model:value="darkProxy" />
          </div>

          <div class="space-y-2">
            <div class="flex items-center justify-between text-xs">
              <span class="font-semibold text-ink">字体大小 ({{ Math.round(store.fontScale * 100) }}%)</span>
              <div class="flex gap-3 text-muted">
                <button class="hover:text-brand" @click="store.setFontScale(0.9)">小</button>
                <button class="hover:text-brand" @click="store.setFontScale(1)">标准</button>
                <button class="hover:text-brand" @click="store.setFontScale(1.15)">大</button>
              </div>
            </div>
            <n-slider v-model:value="fontProxy" :min="0.85" :max="1.3" :step="0.05" />
          </div>
        </div>
      </div>
    </n-scrollbar>

    <!-- Law Chat QR Business Card Modal -->
    <n-modal v-model:show="showQrCard" :bordered="false" class="w-[340px]">
      <div
        class="overflow-hidden rounded-3xl p-5 text-white shadow-2xl"
        style="background: linear-gradient(160deg, #2f6bff 0%, #1d4ed8 100%);"
      >
        <div class="mb-4 flex items-center justify-between text-sm font-semibold">
          <span>Law Chat 名片</span>
          <button class="text-white/80 hover:text-white" @click="showQrCard = false">
            <span class="i-lucide-x" />
          </button>
        </div>

        <div class="space-y-5 rounded-3xl bg-white p-5 text-slate-900 shadow-xl">
          <div class="flex items-center gap-3">
            <UserAvatar :name="store.currentUser?.nickName" :id="store.currentUser?.id" :size="48" />
            <div>
              <div class="text-sm font-bold">{{ store.currentUser?.nickName || '我' }}</div>
              <div class="font-mono text-xs text-slate-400">
                LawID: {{ store.currentUser?.userName || store.currentUser?.id || '-' }}
              </div>
            </div>
          </div>

          <QrCodeBox :size="180" />

          <p class="m-0 text-center text-xs text-slate-400">使用 Law Chat 扫一扫，加我为好友</p>
        </div>

        <div class="mt-4 flex gap-3 text-xs">
          <button
            class="flex-1 rounded-xl border border-white/25 bg-white/15 py-2.5 font-medium text-white transition hover:bg-white/25"
            @click="message.success('已保存名片到剪贴板')"
          >
            保存图片
          </button>
          <button
            class="flex-1 rounded-xl bg-white py-2.5 font-semibold text-[#2f6bff] shadow-md transition hover:opacity-95"
            @click="showQrCard = false"
          >
            完成
          </button>
        </div>
      </div>
    </n-modal>
  </div>
</template>
