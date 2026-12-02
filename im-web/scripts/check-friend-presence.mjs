import assert from 'node:assert/strict'
import path from 'node:path'
import { createServer } from 'vite'
import { createPinia } from 'pinia'

// Run with: node scripts/check-friend-presence.mjs
const friendId = '2115370982613516291'
const otherId = '2002'
const storage = new Map([['im-web-access-token', 'test-token']])
globalThis.localStorage = {
  getItem: (key) => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value),
  removeItem: (key) => storage.delete(key), key: (index) => [...storage.keys()][index] ?? null,
  get length() { return storage.size }
}
globalThis.document = {
  visibilityState: 'visible', documentElement: { style: { setProperty() {} }, classList: { toggle() {} } }, querySelector: () => null
}
globalThis.window = {
  location: { protocol: 'http:', host: 'localhost' },
  setInterval: () => 1, clearInterval() {}, setTimeout, clearTimeout
}
const sockets = []
globalThis.WebSocket = class {
  static OPEN = 1
  static CLOSING = 2
  readyState = 1
  constructor() { sockets.push(this) }
  send() {}
  close() { this.readyState = 3 }
}
let snapshot = [{ userId: friendId, terminals: ['WEB', 'PC'] }, { userId: otherId, terminals: [] }]
let deferPresence = false
let failPresence = false
let releasePresence
let presenceRequests = 0
globalThis.fetch = async (url) => {
  const endpoint = new URL(url, 'http://localhost').pathname
  let data = []
  if (endpoint === '/api/user/self') data = { id: '1001', userName: 'self', nickName: '我' }
  else if (endpoint === '/api/friend/list') data = [{ id: friendId, nickName: '好友甲' }, { id: otherId, nickName: '好友乙' }]
  else if (endpoint === '/api/user/terminal/online') {
    presenceRequests += 1
    const payload = JSON.stringify({ code: failPresence ? 500 : 200, message: '状态查询失败', data: snapshot })
    return { ok: !failPresence, status: failPresence ? 500 : 200, text: async () => {
      if (deferPresence) await new Promise((resolve) => { releasePresence = resolve })
      return payload
    } }
  } else assert.ok(['/group/list', '/api/friend/request/list', '/message/private/loadOfflineMessage', '/group/message/loadOfflineMessage'].includes(endpoint), endpoint)
  return { ok: true, status: 200, text: async () => JSON.stringify({ code: 200, data }) }
}
const flush = () => new Promise(setImmediate)
const server = await createServer({
  configFile: false, envFile: false, resolve: { alias: { '@': path.resolve('src') } },
  server: { middlewareMode: true, hmr: false }, optimizeDeps: { noDiscovery: true, entries: [] },
  define: { 'import.meta.env.VITE_USE_MOCK': '"false"', 'import.meta.env.VITE_API_BASE_URL': '""' }
})
try {
  const { useAppStore } = await server.ssrLoadModule('/src/stores/app.ts')
  const store = useAppStore(createPinia())
  assert.equal(await store.restoreSession(), true)
  assert.equal(store.isOnline(friendId), true)
  assert.equal(store.isOnline(otherId), false, 'Empty terminal lists must not mark offline users online')
  const conversation = store.conversations.find((item) => item.id === friendId)
  assert.equal(conversation.online, true)
  store.rememberUsers([{ id: friendId, userName: 'friend', nickName: '好友甲', online: false }])
  assert.equal(store.userInfo(friendId).online, true, 'Presence must take priority over a stale user card')
  store.groupMembers = [{ userId: friendId, online: false }]
  const socket = sockets.at(-1)
  socket.onopen()
  const frame = (data) => socket.onmessage({ data: JSON.stringify(data) })
  const status = (terminal, online, id = friendId) => frame({ cmd: 3, data: {
    type: 82, sendId: id,
    // Match Fastjson's embedded numeric Long, while the outer sendId is an exact string.
    content: `{"userId":${id},"terminal":${terminal},"online":${online}}`
  } })
  frame({ cmd: 3, data: { id: '10', sendId: friendId, recvId: '1001', type: 0, content: '真实消息', sendTime: 1000 } })
  const unread = store.totalUnread
  const messageCount = store.messages[friendId].length
  status(2, false)
  assert.equal(store.isOnline(friendId), true, 'Logging out of PC must retain an online WEB session')
  assert.equal(store.groupMembers[0].online, true)
  status(0, false)
  assert.equal(store.isOnline(friendId), false)
  assert.equal(conversation.online, false)
  assert.equal(store.userInfo(friendId).online, false)
  status(1, true)
  status(1, true)
  assert.equal(store.isOnline(friendId), true, 'Long user IDs must match the existing friend exactly')
  assert.deepEqual(store.onlineTerminals[friendId], [1])
  assert.equal(store.messages[friendId].length, messageCount)
  assert.equal(store.totalUnread, unread, 'Online status pushes must not create unread chat messages')
  assert.equal(conversation.lastMessage, '真实消息')
  assert.equal(conversation.lastTime, 1000)
  status(0, true, '9999')
  assert.equal(store.isOnline('9999'), false, 'Non-friend presence must be ignored')
  frame({ cmd: 3, data: { type: 82, sendId: friendId, content: 'invalid json' } })
  frame({ cmd: 3, data: { type: 82, sendId: friendId, content: '{"terminal":0,"online":"false"}' } })
  assert.deepEqual(store.onlineTerminals[friendId], [1], 'Malformed status frames must not change presence')

  snapshot = [{ userId: friendId, terminals: [] }, { userId: otherId, terminals: ['APP'] }]
  const previousRequests = presenceRequests
  frame({ cmd: 0, data: {} })
  await flush()
  assert.ok(presenceRequests > previousRequests, 'WS authentication/reconnection must refresh presence')
  assert.equal(store.isOnline(friendId), false)
  assert.equal(store.isOnline(otherId), true)

  snapshot = [{ userId: friendId, terminals: ['PC'] }, { userId: otherId, terminals: [1] }]
  deferPresence = true
  const pending = store.refreshFriendPresence()
  await flush()
  status(2, false)
  status(0, true)
  releasePresence()
  await pending
  deferPresence = false
  assert.deepEqual(store.onlineTerminals[friendId], [0], 'WS deltas received during HTTP sync must override stale terminal data')
  failPresence = true
  await assert.rejects(store.refreshFriendPresence(), /状态查询失败/)
  assert.equal(store.isOnline(friendId), true, 'A failed refresh must retain the latest known state')
  failPresence = false
  deferPresence = true
  const afterLogout = store.refreshFriendPresence()
  await flush()
  store.logout()
  releasePresence()
  await afterLogout
  assert.deepEqual(store.onlineIds, [], 'An old session response must not restore presence after logout')
  console.log('PASS: real WS frame dispatch, long IDs, multi-terminal presence, UI data, no unread pollution, reconnect sync, races and logout')
} finally {
  await server.close()
}
