<script setup lang="ts">
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { NButton, NScrollbar, NSlider, NSwitch, useMessage } from 'naive-ui'
import { API_BASE_URL } from '@/api'
import { themePresets, useAppStore } from '@/stores/app'
import UserAvatar from './UserAvatar.vue'

const store = useAppStore()
const message = useMessage()
const router = useRouter()

function logout() {
  store.logout()
  void router.replace('/login')
}

const darkProxy = computed({
  get: () => store.dark,
  set: (value: boolean) => { store.dark = value }
})

const fontProxy = computed({
  get: () => store.fontScale,
  set: (value: number) => store.setFontScale(value)
})

const statusText = computed(() => ({
  online: '已连接',
  connecting: '连接中',
  offline: '未连接'
}[store.socketStatus]))

function onColorInput(event: Event) {
  const target = event.target as HTMLInputElement
  store.setBrandColor(target.value)
}

function resetAppearance() {
  store.setBrandColor('#2f6bff')
  store.dark = false
  store.setFontScale(1)
  message.success('外观已恢复默认')
}

function reconnect() {
  store.connectSocket()
  message.info('正在重新连接…')
}
</script>

<template>
  <section class="flex h-full flex-col bg-canvas">
    <header class="flex h-[72px] shrink-0 items-center justify-between border-b border-line bg-panel px-6">
      <div>
        <h2 class="m-0 text-[15px] font-semibold">设置</h2>
        <p class="m-0 mt-0.5 text-xs text-muted">外观、连接与账户</p>
      </div>
      <n-button quaternary @click="resetAppearance">
        <span class="i-lucide-rotate-ccw mr-1" />
        恢复默认
      </n-button>
    </header>

    <n-scrollbar class="min-h-0 flex-1">
      <div class="mx-auto max-w-[760px] space-y-5 p-6">
        <div class="flex items-center gap-4 rounded-2xl border border-line bg-panel p-5">
          <UserAvatar
            :name="store.currentUser?.nickName || '我'"
            :id="store.currentUser?.id"
            :size="56"
            rounded="full"
            :online="store.selfOnline"
          />
          <div class="min-w-0 flex-1">
            <div class="flex items-center gap-2">
              <span class="text-base font-semibold">{{ store.currentUser?.nickName || '未登录' }}</span>
              <span
                class="rounded-full px-2 py-0.5 text-[10px] font-medium"
                :class="store.selfOnline ? 'bg-emerald-500/10 text-emerald-500' : 'bg-slate-500/10 text-muted'"
              >
                {{ store.selfOnline ? '在线' : '离线' }}
              </span>
            </div>
            <div class="mt-1 text-xs text-muted">
              @{{ store.currentUser?.userName || '-' }} · ID {{ store.currentUser?.id || '-' }}
            </div>
          </div>
          <n-button type="error" quaternary @click="logout">退出登录</n-button>
        </div>

        <div class="rounded-2xl border border-line bg-panel p-5">
          <h3 class="m-0 mb-1 text-sm font-semibold">主题色</h3>
          <p class="m-0 mb-4 text-xs text-muted">选择预设颜色，或自定义任意色值。</p>
          <div class="flex flex-wrap items-center gap-3">
            <button
              v-for="preset in themePresets"
              :key="preset.value"
              class="flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs transition"
              :class="store.brandColor.toLowerCase() === preset.value.toLowerCase()
                ? 'border-brand bg-brand/10 text-brand'
                : 'border-line text-muted hover:border-brand/50'"
              @click="store.setBrandColor(preset.value)"
            >
              <span class="h-4 w-4 rounded-full ring-2 ring-white/70" :style="{ background: preset.value }" />
              {{ preset.name }}
            </button>
            <label class="flex items-center gap-2 rounded-lg border border-line px-2.5 py-1.5 text-xs text-muted">
              <input
                type="color"
                class="h-5 w-6 cursor-pointer border-0 bg-transparent p-0"
                :value="store.brandColor"
                @input="onColorInput"
              />
              自定义
            </label>
          </div>
        </div>

        <div class="rounded-2xl border border-line bg-panel p-5">
          <h3 class="m-0 mb-4 text-sm font-semibold">显示与阅读</h3>
          <div class="flex items-center justify-between border-b border-line pb-4">
            <div>
              <div class="text-sm">暗黑模式</div>
              <div class="mt-0.5 text-xs text-muted">降低夜间浏览的视觉刺激</div>
            </div>
            <n-switch v-model:value="darkProxy">
              <template #checked-icon><span class="i-lucide-moon text-[11px]" /></template>
              <template #unchecked-icon><span class="i-lucide-sun text-[11px]" /></template>
            </n-switch>
          </div>
          <div class="pt-4">
            <div class="mb-3 flex items-center justify-between">
              <div>
                <div class="text-sm">字体大小</div>
                <div class="mt-0.5 text-xs text-muted">当前 {{ Math.round(store.fontScale * 100) }}%</div>
              </div>
              <div class="flex gap-2 text-xs text-muted">
                <button class="hover:text-brand" @click="store.setFontScale(0.9)">小</button>
                <button class="hover:text-brand" @click="store.setFontScale(1)">标准</button>
                <button class="hover:text-brand" @click="store.setFontScale(1.15)">大</button>
              </div>
            </div>
            <n-slider v-model:value="fontProxy" :min="0.85" :max="1.3" :step="0.05" />
          </div>
        </div>

        <div class="rounded-2xl border border-line bg-panel p-5">
          <div class="mb-4 flex items-center justify-between">
            <h3 class="m-0 text-sm font-semibold">连接状态</h3>
            <n-button size="tiny" secondary @click="reconnect">重新连接</n-button>
          </div>
          <div class="grid grid-cols-2 gap-4 text-xs">
            <div>
              <div class="text-muted">运行模式</div>
              <div class="mt-1 font-medium">
                {{ store.useMock ? '演示模式（内置数据）' : '连接真实后端' }}
              </div>
            </div>
            <div>
              <div class="text-muted">WebSocket</div>
              <div class="mt-1 font-medium" :class="store.socketStatus === 'online' ? 'text-emerald-500' : 'text-muted'">
                {{ statusText }}
              </div>
            </div>
            <div>
              <div class="text-muted">HTTP 地址</div>
              <div class="mt-1 break-all font-medium">{{ API_BASE_URL || '/api 代理（19090）' }}</div>
            </div>
            <div>
              <div class="text-muted">WS 路径</div>
              <div class="mt-1 font-medium">ws://当前域名/im</div>
            </div>
          </div>
          <p v-if="store.connectionNotice" class="mb-0 mt-4 rounded-lg bg-amber-500/10 px-3 py-2 text-xs text-amber-600">
            {{ store.connectionNotice }}
          </p>
        </div>
      </div>
    </n-scrollbar>
  </section>
</template>
