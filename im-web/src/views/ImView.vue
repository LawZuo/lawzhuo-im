<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { NButton, NModal, NSpace } from 'naive-ui'
import BrandLogo from '@/components/BrandLogo.vue'
import ChatPanel from '@/components/ChatPanel.vue'
import ContactPanel from '@/components/ContactPanel.vue'
import ConversationList from '@/components/ConversationList.vue'
import SettingsPanel from '@/components/SettingsPanel.vue'
import SideRail from '@/components/SideRail.vue'
import { useAppStore } from '@/stores/app'

const store = useAppStore()
const router = useRouter()
const ready = ref(false)

const forceLogoutVisible = computed({
  get: () => Boolean(store.forceLogoutReason),
  set: (value: boolean) => {
    if (!value) goLogin()
  }
})

onMounted(async () => {
  if (!store.token) {
    await router.replace('/login')
    return
  }
  const ok = await store.restoreSession()
  ready.value = true
  if (!ok) await router.replace('/login')
})

function goLogin() {
  store.logout()
  void router.replace('/login')
}
</script>

<template>
  <div class="flex h-full w-full overflow-hidden bg-canvas text-ink">
    <template v-if="ready">
      <!-- Left #2f6bff Navigation Rail -->
      <SideRail />

      <!-- Tab 1: Messages (Flat Conversation List + Chat Panel + Group Drawer) -->
      <template v-if="store.activeTab === 'chats'">
        <aside class="h-full w-72 shrink-0 border-r border-line">
          <ConversationList />
        </aside>
        <ChatPanel />
      </template>

      <!-- Tab 2: Friends & Groups (2-Column Directory + Detail Panel) -->
      <ContactPanel v-else-if="store.activeTab === 'contacts' || store.activeTab === 'groups'" />

      <!-- Tab 3: Me & Settings (2-Column Profile/Status + Settings Detail) -->
      <SettingsPanel v-else />
    </template>

    <div v-else class="flex h-full w-full items-center justify-center">
      <div class="flex flex-col items-center gap-4 text-muted">
        <BrandLogo :size="52" radius="16px" />
        <div class="flex items-center gap-2 text-xs">
          <span class="i-lucide-loader-circle animate-spin text-base text-brand" />
          <span>正在加载 Law Chat 会话…</span>
        </div>
      </div>
    </div>

    <n-modal
      v-model:show="forceLogoutVisible"
      preset="card"
      title="连接已断开"
      class="w-[400px]"
      :closable="false"
      :mask-closable="false"
    >
      <p class="m-0 text-sm leading-7 text-muted">{{ store.forceLogoutReason }}</p>
      <template #footer>
        <n-space justify="end">
          <n-button type="primary" @click="goLogin">重新登录</n-button>
        </n-space>
      </template>
    </n-modal>
  </div>
</template>
