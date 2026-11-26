<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { NButton, NInput, NModal, useMessage } from 'naive-ui'
import { api } from '@/api'
import { useAppStore } from '@/stores/app'

const router = useRouter()
const message = useMessage()
const store = useAppStore()
const loading = ref(false)
const showRegister = ref(false)
const registering = ref(false)

const form = reactive({
  username: store.useMock ? 'demo' : '',
  password: store.useMock ? '123456' : ''
})

const registerForm = reactive({
  nickName: '',
  username: '',
  password: ''
})

onMounted(() => {
  if (store.token) void router.replace('/im')
})

async function submit() {
  if (!form.username.trim() || !form.password) {
    message.warning('请输入账号和密码')
    return
  }
  loading.value = true
  try {
    await store.login(form.username.trim(), form.password)
    await router.push('/im')
  } catch (error) {
    message.error(error instanceof Error ? error.message : '登录失败')
  } finally {
    loading.value = false
  }
}

async function register() {
  if (!registerForm.nickName.trim() || !registerForm.username.trim() || registerForm.password.length < 5) {
    message.warning('请填写昵称、账号和至少 5 位密码')
    return
  }
  registering.value = true
  try {
    await api.auth.register({
      nickName: registerForm.nickName.trim(),
      username: registerForm.username.trim(),
      password: registerForm.password
    })
    message.success('注册成功，请登录')
    form.username = registerForm.username.trim()
    form.password = ''
    showRegister.value = false
  } catch (error) {
    message.error(error instanceof Error ? error.message : '注册失败')
  } finally {
    registering.value = false
  }
}
</script>

<template>
  <div class="relative flex h-full w-full overflow-hidden bg-canvas">
    <div class="pointer-events-none absolute -left-40 -top-40 h-[520px] w-[520px] rounded-full bg-brand/20 blur-3xl" />
    <div class="pointer-events-none absolute -bottom-52 right-[10%] h-[480px] w-[480px] rounded-full bg-indigo-400/20 blur-3xl" />

    <section class="relative hidden w-[54%] flex-col justify-between p-14 lg:flex">
      <div class="flex items-center gap-3">
        <div class="flex h-11 w-11 items-center justify-center rounded-2xl bg-brand text-lg font-black text-white shadow-lg shadow-brand/30">
          L
        </div>
        <span class="text-xl font-bold tracking-tight">LawIM</span>
      </div>

      <div class="max-w-[520px]">
        <div class="mb-7 inline-flex items-center gap-2 rounded-full border border-brand/20 bg-brand/10 px-3 py-1.5 text-xs font-medium text-brand">
          <span class="h-1.5 w-1.5 rounded-full bg-brand" />
          为高效协作而生的即时通信
        </div>
        <h1 class="m-0 text-[46px] font-bold leading-[1.18] tracking-tight">
          让每一次沟通<br>
          <span class="text-brand">都清晰可达</span>
        </h1>
        <p class="mt-6 max-w-[440px] text-[15px] leading-7 text-muted">
          消息、好友、群聊与实时状态一站式整合。基于 im-platform 与 im-server 接口构建，支持主题定制、暗黑模式与字号调节。
        </p>
        <div class="mt-10 flex gap-8">
          <div>
            <div class="text-2xl font-bold">24</div>
            <div class="mt-1 text-xs text-muted">平台接口</div>
          </div>
          <div>
            <div class="text-2xl font-bold">6</div>
            <div class="mt-1 text-xs text-muted">WebSocket 指令</div>
          </div>
          <div>
            <div class="text-2xl font-bold">PC</div>
            <div class="mt-1 text-xs text-muted">桌面端体验</div>
          </div>
        </div>
      </div>

      <p class="m-0 text-xs text-muted">© 2026 LawIM · Powered by Vue 3 + Vite</p>
    </section>

    <section class="relative flex flex-1 items-center justify-center px-6">
      <div class="w-full max-w-[400px] rounded-3xl border border-line bg-panel p-8 shadow-panel">
        <div class="mb-8">
          <h2 class="m-0 text-2xl font-bold tracking-tight">欢迎回来</h2>
          <p class="m-0 mt-2 text-sm text-muted">登录 LawIM，继续你的对话</p>
        </div>

        <div class="space-y-4">
          <div>
            <label class="mb-1.5 block text-xs font-medium text-muted">账号</label>
            <n-input v-model:value="form.username" size="large" placeholder="请输入账号" @keydown.enter="submit">
              <template #prefix><span class="i-lucide-user text-muted" /></template>
            </n-input>
          </div>
          <div>
            <label class="mb-1.5 block text-xs font-medium text-muted">密码</label>
            <n-input
              v-model:value="form.password"
              type="password"
              show-password-on="click"
              size="large"
              placeholder="请输入密码"
              @keydown.enter="submit"
            >
              <template #prefix><span class="i-lucide-lock-keyhole text-muted" /></template>
            </n-input>
          </div>
        </div>

        <n-button
          class="mt-6 w-full"
          size="large"
          type="primary"
          :loading="loading"
          @click="submit"
        >
          登录
          <span class="i-lucide-arrow-right ml-1.5" />
        </n-button>

        <div class="mt-5 flex items-center justify-between text-xs">
          <span class="text-muted">还没有账号？</span>
          <button class="font-medium text-brand hover:underline" @click="showRegister = true">立即注册</button>
        </div>

        <div v-if="store.useMock" class="mt-6 rounded-xl bg-brand/10 p-3.5 text-xs leading-6 text-brand">
          <div class="flex items-center gap-1.5 font-semibold">
            <span class="i-lucide-sparkles" />
            演示模式
          </div>
          已预填账号 <b>demo / 123456</b>，可直接登录体验。修改 <code>.env.development</code> 中的
          <code>VITE_USE_MOCK=false</code> 可连接真实后端。
        </div>
      </div>
    </section>

    <n-modal v-model:show="showRegister" preset="card" title="注册账号" class="w-[420px]">
      <div class="space-y-4">
        <div>
          <label class="mb-1.5 block text-xs font-medium text-muted">昵称</label>
          <n-input v-model:value="registerForm.nickName" placeholder="你的显示名称" />
        </div>
        <div>
          <label class="mb-1.5 block text-xs font-medium text-muted">账号</label>
          <n-input v-model:value="registerForm.username" placeholder="用于登录的账号" />
        </div>
        <div>
          <label class="mb-1.5 block text-xs font-medium text-muted">密码</label>
          <n-input v-model:value="registerForm.password" type="password" show-password-on="click" placeholder="至少 5 位" />
        </div>
        <div class="flex justify-end gap-2">
          <n-button @click="showRegister = false">取消</n-button>
          <n-button type="primary" :loading="registering" @click="register">注册</n-button>
        </div>
      </div>
    </n-modal>
  </div>
</template>
