<script setup lang="ts">
import { onMounted, onUnmounted, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useMessage } from 'naive-ui'
import { api } from '@/api'
import { useAppStore } from '@/stores/app'
import BrandLogo from '@/components/BrandLogo.vue'
import QrCodeBox from '@/components/QrCodeBox.vue'

const router = useRouter()
const message = useMessage()
const store = useAppStore()

type AuthMode = 'login' | 'register' | 'qr'
type LoginMethod = 'password' | 'sms'

const authMode = ref<AuthMode>('login')
const loginMethod = ref<LoginMethod>('password')
const loading = ref(false)
const registering = ref(false)
const agreed = ref(true)
const showPassword = ref(false)
const smsCountdown = ref(0)
let smsTimer: ReturnType<typeof setInterval> | null = null

const form = reactive({
  username: store.useMock ? 'demo' : '',
  password: store.useMock ? '123456' : '',
  phone: '',
  smsCode: ''
})

const registerForm = reactive({
  nickName: '',
  username: '',
  password: ''
})

onMounted(() => {
  if (store.token) void router.replace('/im')
})

onUnmounted(() => {
  if (smsTimer) clearInterval(smsTimer)
})

function toggleQr() {
  authMode.value = authMode.value === 'qr' ? 'login' : 'qr'
}

function triggerSmsCode() {
  if (smsCountdown.value > 0) return
  message.info('验证码登录暂为预览模式，请使用账号密码登录')
  smsCountdown.value = 60
  smsTimer = setInterval(() => {
    smsCountdown.value -= 1
    if (smsCountdown.value <= 0 && smsTimer) {
      clearInterval(smsTimer)
      smsTimer = null
    }
  }, 1000)
}

async function submitLogin() {
  if (loginMethod.value === 'sms') {
    message.info('短信验证码登录即将开放，请切换「密码登录」')
    return
  }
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

async function submitRegister() {
  if (!agreed.value) {
    message.warning('请先阅读并同意用户协议和隐私政策')
    return
  }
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
    authMode.value = 'login'
    loginMethod.value = 'password'
  } catch (error) {
    message.error(error instanceof Error ? error.message : '注册失败')
  } finally {
    registering.value = false
  }
}
</script>

<template>
  <div
    class="flex h-full w-full items-center justify-center overflow-y-auto p-4 sm:p-8"
    :style="{
      background: store.dark
        ? 'radial-gradient(circle at top right, #172554 0%, #0b0f19 60%)'
        : 'linear-gradient(135deg, #eef4ff 0%, #f8fafc 55%, #dbeafe 100%)'
    }"
  >
    <!-- Auth Split Card -->
    <div class="grid w-full max-w-[920px] grid-cols-1 overflow-hidden rounded-3xl border border-line bg-panel shadow-2xl md:grid-cols-12" style="min-height: 580px;">
      <!-- Left Brand Visual Column -->
      <section
        class="relative hidden flex-col justify-between overflow-hidden p-9 text-white md:col-span-5 md:flex"
        style="background: linear-gradient(155deg, #2f6bff 0%, #1d56e6 60%, #1741b8 100%);"
      >
        <div class="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-white/10 blur-2xl" />
        <div class="pointer-events-none absolute -bottom-12 -left-12 h-48 w-48 rounded-full bg-blue-300/15 blur-2xl" />

        <div class="relative z-10 space-y-6">
          <div class="flex items-center gap-3">
            <BrandLogo :size="44" variant="glass" radius="14px" />
            <span class="text-xl font-extrabold tracking-tight">Law Chat</span>
          </div>

          <div class="space-y-2.5 pt-2">
            <h1 class="m-0 text-2xl font-bold leading-snug">
              让每一次沟通<br>都清晰、高效、无负担
            </h1>
            <p class="m-0 text-xs leading-relaxed text-blue-100/90">
              轻盈克制的跨端即时通讯体验，消息秒达、多端同步，专注真正重要的对话。
            </p>
          </div>
        </div>

        <div class="relative z-10 space-y-3 pt-8">
          <div class="flex items-center gap-3 rounded-2xl border border-white/15 bg-white/10 p-3.5 backdrop-blur">
            <span class="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/15 text-base">
              <span class="i-lucide-zap" />
            </span>
            <div>
              <div class="text-xs font-semibold">毫秒级消息必达</div>
              <div class="mt-0.5 text-[11px] text-blue-100/80">长连接保活与离线漫游同步</div>
            </div>
          </div>
          <div class="flex items-center gap-3 rounded-2xl border border-white/15 bg-white/10 p-3.5 backdrop-blur">
            <span class="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/15 text-base">
              <span class="i-lucide-shield-check" />
            </span>
            <div>
              <div class="text-xs font-semibold">全链路安全加密</div>
              <div class="mt-0.5 text-[11px] text-blue-100/80">多设备登录管理与隐私保护</div>
            </div>
          </div>
        </div>
      </section>

      <!-- Right Interactive Form Column -->
      <section class="relative flex flex-col justify-between bg-panel p-7 sm:p-10 md:col-span-7">
        <!-- Top-Right QR / Account Toggle -->
        <button
          type="button"
          class="absolute right-5 top-5 flex items-center gap-1.5 rounded-xl border border-line bg-soft/70 px-3 py-1.5 text-xs font-medium text-muted transition hover:border-brand hover:text-brand"
          @click="toggleQr"
        >
          <span :class="authMode === 'qr' ? 'i-lucide-keyboard' : 'i-lucide-qr-code'" />
          <span>{{ authMode === 'qr' ? '账号登录' : '扫码登录' }}</span>
        </button>

        <!-- Mobile Brand Header -->
        <div class="mb-6 flex items-center gap-2.5 md:hidden">
          <BrandLogo :size="36" radius="11px" />
          <span class="text-lg font-extrabold tracking-tight">Law Chat</span>
        </div>

        <!-- Body -->
        <div class="mx-auto my-auto w-full max-w-[360px] py-4">
          <!-- QR Login Mode -->
          <div v-if="authMode === 'qr'" class="space-y-5 text-center">
            <div>
              <h2 class="m-0 text-xl font-bold">扫码安全登录</h2>
              <p class="m-0 mt-1 text-xs text-muted">打开手机 Law Chat 扫一扫，免密极速登录</p>
            </div>
            <QrCodeBox :size="192" />
            <div class="text-xs text-muted">
              二维码有效期 2 分钟 ·
              <button type="button" class="font-medium text-brand hover:underline" @click="message.success('二维码已刷新')">
                刷新
              </button>
            </div>
          </div>

          <!-- Register Mode -->
          <form v-else-if="authMode === 'register'" class="space-y-4" @submit.prevent="submitRegister">
            <div>
              <h2 class="m-0 text-xl font-bold">创建 Law Chat 账号</h2>
              <p class="m-0 mt-1 text-xs text-muted">只需 30 秒，开启你的即时通讯体验</p>
            </div>

            <div class="space-y-3 text-xs">
              <div class="space-y-1">
                <label class="font-medium text-muted">昵称</label>
                <input
                  v-model="registerForm.nickName"
                  type="text"
                  required
                  placeholder="输入你的昵称"
                  class="w-full rounded-xl border border-line bg-soft px-3.5 py-2.5 text-ink outline-none transition focus:border-brand focus:bg-panel"
                >
              </div>
              <div class="space-y-1">
                <label class="font-medium text-muted">LawID / 登录账号</label>
                <input
                  v-model="registerForm.username"
                  type="text"
                  required
                  placeholder="请输入登录账号"
                  class="w-full rounded-xl border border-line bg-soft px-3.5 py-2.5 text-ink outline-none transition focus:border-brand focus:bg-panel"
                >
              </div>
              <div class="space-y-1">
                <label class="font-medium text-muted">设置密码</label>
                <input
                  v-model="registerForm.password"
                  type="password"
                  required
                  placeholder="至少 5 位登录密码"
                  class="w-full rounded-xl border border-line bg-soft px-3.5 py-2.5 text-ink outline-none transition focus:border-brand focus:bg-panel"
                >
              </div>
            </div>

            <label class="flex cursor-pointer items-center gap-2 text-xs text-muted">
              <input v-model="agreed" type="checkbox" class="accent-[#2f6bff]">
              <span>我已阅读并同意 <span class="text-brand">用户协议</span> 和 <span class="text-brand">隐私政策</span></span>
            </label>

            <button
              type="submit"
              :disabled="registering"
              class="w-full rounded-xl bg-brand py-2.5 text-xs font-semibold text-white shadow-md shadow-brand/25 transition hover:opacity-95 disabled:opacity-60"
            >
              {{ registering ? '注册中…' : '立即注册' }}
            </button>

            <div class="text-center text-xs text-muted">
              已有账号？
              <button type="button" class="font-semibold text-brand hover:underline" @click="authMode = 'login'">
                返回登录
              </button>
            </div>
          </form>

          <!-- Login Mode -->
          <form v-else class="space-y-5" @submit.prevent="submitLogin">
            <div>
              <h2 class="m-0 text-xl font-bold">欢迎登录 Law Chat</h2>
              <p class="m-0 mt-1 text-xs text-muted">请选择你习惯的方式登录账号</p>
            </div>

            <!-- Method Switch Pills -->
            <div class="flex items-center gap-5 border-b border-line text-xs">
              <button
                type="button"
                class="border-b-2 pb-2.5 font-semibold transition"
                :class="loginMethod === 'password' ? 'border-brand text-brand' : 'border-transparent text-muted hover:text-ink'"
                @click="loginMethod = 'password'"
              >
                密码登录
              </button>
              <button
                type="button"
                class="border-b-2 pb-2.5 font-semibold transition"
                :class="loginMethod === 'sms' ? 'border-brand text-brand' : 'border-transparent text-muted hover:text-ink'"
                @click="loginMethod = 'sms'"
              >
                验证码登录
              </button>
            </div>

            <div class="space-y-3.5 text-xs">
              <template v-if="loginMethod === 'password'">
                <div class="space-y-1">
                  <label class="font-medium text-muted">账号 / LawID</label>
                  <div class="flex items-center gap-2 rounded-xl border border-line bg-soft px-3.5 py-2.5 transition focus-within:border-brand focus-within:bg-panel">
                    <span class="i-lucide-user text-muted" />
                    <input
                      v-model="form.username"
                      type="text"
                      placeholder="请输入账号或 LawID"
                      class="flex-1 bg-transparent text-ink outline-none"
                    >
                  </div>
                </div>
                <div class="space-y-1">
                  <div class="flex items-center justify-between">
                    <label class="font-medium text-muted">登录密码</label>
                    <button type="button" class="text-muted hover:text-ink" @click="message.info('请联系管理员重置密码')">
                      忘记密码？
                    </button>
                  </div>
                  <div class="flex items-center gap-2 rounded-xl border border-line bg-soft px-3.5 py-2.5 transition focus-within:border-brand focus-within:bg-panel">
                    <span class="i-lucide-lock-keyhole text-muted" />
                    <input
                      v-model="form.password"
                      :type="showPassword ? 'text' : 'password'"
                      placeholder="请输入密码"
                      class="flex-1 bg-transparent text-ink outline-none"
                    >
                    <button type="button" class="text-muted hover:text-ink" @click="showPassword = !showPassword">
                      <span :class="showPassword ? 'i-lucide-eye-off' : 'i-lucide-eye'" />
                    </button>
                  </div>
                </div>
              </template>

              <template v-else>
                <div class="space-y-1">
                  <label class="font-medium text-muted">手机号</label>
                  <div class="flex items-center gap-2 rounded-xl border border-line bg-soft px-3.5 py-2.5 transition focus-within:border-brand focus-within:bg-panel">
                    <span class="font-medium text-muted">+86</span>
                    <span class="h-3.5 w-px bg-line" />
                    <input
                      v-model="form.phone"
                      type="text"
                      placeholder="请输入 11 位手机号"
                      class="flex-1 bg-transparent text-ink outline-none"
                    >
                  </div>
                </div>
                <div class="space-y-1">
                  <label class="font-medium text-muted">短信验证码</label>
                  <div class="flex items-center gap-2">
                    <input
                      v-model="form.smsCode"
                      type="text"
                      placeholder="请输入 6 位验证码"
                      class="flex-1 rounded-xl border border-line bg-soft px-3.5 py-2.5 text-ink outline-none transition focus:border-brand focus:bg-panel"
                    >
                    <button
                      type="button"
                      :disabled="smsCountdown > 0"
                      class="shrink-0 rounded-xl bg-brand-tint px-3.5 py-2.5 font-medium text-brand transition hover:opacity-90 disabled:opacity-60"
                      @click="triggerSmsCode"
                    >
                      {{ smsCountdown > 0 ? `${smsCountdown}s 后重发` : '获取验证码' }}
                    </button>
                  </div>
                </div>
              </template>
            </div>

            <button
              type="submit"
              :disabled="loading"
              class="w-full rounded-xl bg-brand py-2.5 text-xs font-semibold text-white shadow-md shadow-brand/25 transition hover:opacity-95 disabled:opacity-60"
            >
              {{ loading ? '登录中…' : '登录 Law Chat' }}
            </button>

            <div class="text-center text-xs text-muted">
              还没有账号？
              <button type="button" class="font-semibold text-brand hover:underline" @click="authMode = 'register'">
                免费注册
              </button>
            </div>

            <div v-if="store.useMock" class="rounded-xl border border-brand/20 bg-brand-tint p-3 text-[11px] leading-5 text-brand">
              <div class="flex items-center gap-1.5 font-semibold">
                <span class="i-lucide-sparkles" />
                演示模式
              </div>
              已预填账号 <b>demo / 123456</b>，可直接登录体验。修改 <code>VITE_USE_MOCK=false</code> 可连接真实后端。
            </div>
          </form>
        </div>

        <!-- Bottom Footer -->
        <div class="flex items-center justify-between border-t border-line pt-4 text-[11px] text-muted">
          <span>© 2026 Law Chat</span>
          <div class="flex items-center gap-3">
            <span class="cursor-pointer hover:text-ink">用户协议</span>
            <span class="cursor-pointer hover:text-ink">隐私政策</span>
          </div>
        </div>
      </section>
    </div>
  </div>
</template>
