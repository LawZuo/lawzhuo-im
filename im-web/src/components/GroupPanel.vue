<script setup lang="ts">
import { computed, ref } from 'vue'
import { NButton, NCheckbox, NCheckboxGroup, NInput, NModal, NScrollbar, useMessage } from 'naive-ui'
import { useAppStore } from '@/stores/app'
import UserAvatar from './UserAvatar.vue'

const store = useAppStore()
const message = useMessage()
const keyword = ref('')
const showCreate = ref(false)
const selected = ref<string[]>([])
const creating = ref(false)

const filteredGroups = computed(() => {
  const key = keyword.value.trim().toLowerCase()
  return store.groups.filter((group) => !key || (group.showGroupName || group.name).toLowerCase().includes(key))
})

async function createGroup() {
  if (!selected.value.length) {
    message.warning('请至少选择一位好友')
    return
  }
  creating.value = true
  try {
    await store.createGroup([...selected.value])
    message.success('群聊已创建')
    showCreate.value = false
    selected.value = []
  } catch (error) {
    message.error(error instanceof Error ? error.message : '创建失败')
  } finally {
    creating.value = false
  }
}
</script>

<template>
  <div class="flex h-full flex-col bg-panel">
    <div class="px-4 pb-3 pt-5">
      <div class="mb-4 flex items-center justify-between">
        <div>
          <h1 class="m-0 text-[19px] font-semibold tracking-tight">群聊</h1>
          <p class="m-0 mt-0.5 text-xs text-muted">{{ store.groups.length }} 个群聊</p>
        </div>
        <n-button size="small" type="primary" secondary @click="showCreate = true">
          <span class="i-lucide-plus mr-1" />
          新建
        </n-button>
      </div>
      <n-input v-model:value="keyword" size="small" clearable placeholder="搜索群聊">
        <template #prefix>
          <span class="i-lucide-search text-muted" />
        </template>
      </n-input>
    </div>

    <n-scrollbar class="min-h-0 flex-1">
      <div class="px-2 pb-4">
        <button
          v-for="group in filteredGroups"
          :key="group.id"
          class="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition hover:bg-soft"
          @click="store.openConversation(group.id)"
        >
          <UserAvatar :name="group.showGroupName || group.name" :id="group.id" :group="true" :size="38" />
          <div class="min-w-0 flex-1">
            <div class="truncate text-sm font-medium">{{ group.showGroupName || group.name }}</div>
            <div class="mt-0.5 truncate text-[11px] text-muted">{{ group.notice || '暂无群公告' }}</div>
          </div>
          <span class="i-lucide-chevron-right text-muted" />
        </button>
      </div>
    </n-scrollbar>

    <n-modal v-model:show="showCreate" preset="card" title="创建群聊" class="w-[460px]">
      <p class="mb-3 mt-0 text-xs text-muted">选择好友，群名称将根据好友昵称自动生成。</p>
      <n-scrollbar style="max-height: 300px">
        <n-checkbox-group v-model:value="selected">
          <div class="space-y-1 pr-2">
            <n-checkbox
              v-for="friend in store.friends"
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
      <div class="mt-4 flex justify-end gap-2">
        <n-button @click="showCreate = false">取消</n-button>
        <n-button type="primary" :loading="creating" @click="createGroup">创建</n-button>
      </div>
    </n-modal>
  </div>
</template>
