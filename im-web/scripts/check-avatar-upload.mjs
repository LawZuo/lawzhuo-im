import assert from 'node:assert/strict'
import path from 'node:path'
import { createServer } from 'vite'
import vue from '@vitejs/plugin-vue'
import { createPinia } from 'pinia'
import { createSSRApp } from 'vue'
import { renderToString } from 'vue/server-renderer'

// Run with: node scripts/check-avatar-upload.mjs
const storage = new Map([['im-web-access-token', 'avatar-upload-token']])
globalThis.localStorage = {
  getItem: (key) => storage.get(key) ?? null,
  setItem: (key, value) => storage.set(key, value)
}
globalThis.document = {
  documentElement: { style: { setProperty() {} }, classList: { toggle() {} } },
  querySelector: () => null
}
const calls = []
let failUpload = false
let deferResponse = false
let releaseResponse
const uploaded = { originUrl: '/files/avatar.png', thumbUrl: '/files/avatar-thumb.png' }
globalThis.fetch = async (url, options) => {
  calls.push({ url, options })
  if (deferResponse) await new Promise((resolve) => { releaseResponse = resolve })
  return new Response(JSON.stringify({
    code: failUpload ? 400 : 200,
    message: failUpload ? 'Upload failed' : 'OK',
    data: uploaded
  }), { status: failUpload ? 400 : 200 })
}

const server = await createServer({
  configFile: false, envFile: false,
  plugins: [vue()],
  resolve: { alias: { '@': path.resolve('src') } },
  server: { middlewareMode: true, hmr: false },
  optimizeDeps: { noDiscovery: true, entries: [] },
  define: { 'import.meta.env.VITE_USE_MOCK': '"false"', 'import.meta.env.VITE_API_BASE_URL': '""' }
})
try {
  const { api, ApiError } = await server.ssrLoadModule('/src/api/index.ts')
  const file = new File([Uint8Array.from([137, 80, 78, 71])], 'avatar.png', { type: 'image/png' })
  assert.deepEqual(await api.upload.avatar(file), uploaded)
  const { url, options } = calls[0]
  assert.equal(url, '/upload/avatar')
  assert.equal(options.method, 'POST')
  assert.equal(options.headers.Authorization, 'Bearer avatar-upload-token')
  assert.ok(options.body instanceof FormData)
  assert.deepEqual([...options.body.keys()], ['file'])
  assert.equal(new Headers(options.headers).has('Content-Type'), false)

  // Exercise browser-style multipart serialization, including its generated boundary.
  const request = new Request(new URL(url, 'http://localhost'), options)
  assert.match(request.headers.get('Content-Type'), /^multipart\/form-data; boundary=.+/)
  const body = await request.formData()
  const part = body.get('file')
  assert.equal(part.name, file.name)
  assert.equal(part.type, file.type)
  assert.deepEqual(await part.arrayBuffer(), await file.arrayBuffer())

  failUpload = true
  await assert.rejects(api.upload.avatar(file), (error) =>
    error instanceof ApiError && error.code === 400 && error.status === 400 && error.message === 'Upload failed')

  // Existing JSON callers must keep their original content type and serialization.
  failUpload = false
  const dto = { username: 'test', password: 'secret', terminal: 0 }
  await api.auth.login(dto)
  const jsonCall = calls.at(-1)
  assert.equal(jsonCall.options.headers['Content-Type'], 'application/json')
  assert.deepEqual(JSON.parse(jsonCall.options.body), dto)

  const { useAppStore } = await server.ssrLoadModule('/src/stores/app.ts')
  const pinia = createPinia()
  const store = useAppStore(pinia)
  const user = { id: '1001', userName: 'test', nickName: 'Test', headImage: '/old.png' }
  store.currentUser = { ...user }
  const changes = { headImage: uploaded.originUrl, headImageThumb: uploaded.thumbUrl }
  failUpload = true
  await assert.rejects(store.updateProfile(changes), /Upload failed/)
  assert.deepEqual(store.currentUser, user, 'Failed saves must preserve the current avatar')
  failUpload = false
  await store.updateProfile(changes)
  const saveCall = calls.at(-1)
  assert.equal(saveCall.url, '/api/user/update')
  assert.equal(saveCall.options.method, 'PUT')
  assert.deepEqual(JSON.parse(saveCall.options.body), { ...user, ...changes })
  assert.equal(store.currentUser.headImage, uploaded.originUrl)
  assert.equal(store.currentUser.headImageThumb, uploaded.thumbUrl)

  const { default: UserAvatar } = await server.ssrLoadModule('/src/components/UserAvatar.vue')
  const avatar = createSSRApp(UserAvatar, { id: user.id, name: user.nickName })
  avatar.use(pinia)
  assert.match(await renderToString(avatar), /src="\/files\/avatar-thumb.png"/)

  const count = calls.length
  await assert.rejects(store.updateProfile({ nickName: ' ' }))
  await assert.rejects(store.updateProfile({ signature: 'x'.repeat(129) }))
  assert.equal(calls.length, count, 'Invalid profiles must not be submitted')

  deferResponse = true
  const pendingSave = store.updateProfile({ nickName: 'Pending' })
  store.currentUser = { id: '2002', userName: 'other', nickName: 'Other' }
  releaseResponse()
  await assert.rejects(pendingSave, /登录状态已变更/)
  assert.equal(store.currentUser.nickName, 'Other', 'A late response must not change another session')
  console.log('PASS: multipart upload, auth, response URLs, JSON requests, profile persistence requests, failed saves, avatar rendering, validation and session changes')
} finally {
  await server.close()
}
