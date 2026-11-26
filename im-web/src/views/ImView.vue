<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { NButton, NModal, NSpace } from 'naive-ui'
import ChatPanel from '@/components/ChatPanel.vue'
import ContactPanel from '@/components/ContactPanel.vue'
import ConversationList from '@/components/ConversationList.vue'
import GroupPanel from '@/components/GroupPanel.vue'
import RequestPanel from '@/components/RequestPanel.vue'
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
      <SideRail />

      <aside class="h-full w-[264px] shrink-0 border-r border-line">
        <ConversationList v-if="store.activeTab === 'chats' || store.activeTab === 'settings'" />
        <ContactPanel v-else-if="store.activeTab === 'contacts'" />
        <GroupPanel v-else-if="store.activeTab === 'groups'" />
        <RequestPanel v-else-if="store.activeTab === 'requests'" />
      </aside>

      <SettingsPanel v-if="store.activeTab === 'settings'" />
      <ChatPanel v-else />
    </template>

    <div v-else class="flex h-full w-full items-center justify-center">
      <div class="flex flex-col items-center gap-4 text-muted">
        <span class="i-lucide-loader-circle animate-spin text-3xl text-brand" />
        <span class="text-sm">正在加载会话…</span>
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
