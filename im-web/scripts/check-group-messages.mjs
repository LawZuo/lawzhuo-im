import assert from 'node:assert/strict'
import path from 'node:path'
import { createServer } from 'vite'
import { createPinia } from 'pinia'

// Run with: node scripts/check-group-messages.mjs
// Exercise the real request layer and store without a running backend/browser.
const storage = new Map([['im-web-access-token', 'test-token']])
globalThis.localStorage = {
  getItem: (key) => storage.get(key) ?? null,
  setItem: (key, value) => storage.set(key, value),
  removeItem: (key) => storage.delete(key),
  key: (index) => [...storage.keys()][index] ?? null,
  get length() { return storage.size }
}
globalThis.document = {
  visibilityState: 'visible',
  documentElement: { style: { setProperty() {} }, classList: { toggle() {} } },
  querySelector: () => null
}
const groupId = '2115370982613516291'
const messageId = '2115370982613516292'
const nextId = '2115370982613516293'
const selfId = '1001'
const offlineMessage = {
  id: messageId, groupId, sendId: '2001', sendNickName: '群内昵称', seqNo: '5',
  content: '离线消息', type: 0, status: 0, sendTime: 1000, receipt: true
}
const calls = []
let offlineBatch = [offlineMessage]
let failRead = false
globalThis.fetch = async (url, options) => {
  const parsed = new URL(url, 'http://localhost')
  calls.push({ url: parsed, ...options })
  let data
  switch (parsed.pathname) {
    case '/api/user/self': data = { id: selfId, userName: 'self', nickName: '我' }; break
    case '/api/friend/list':
    case '/api/friend/request/list':
    case '/message/private/loadOfflineMessage': data = []; break
    case '/group/list': data = [{ id: groupId, name: '测试群' }]; break
    case '/group/message/loadOfflineMessage': data = offlineBatch; break
    case '/group/message/readed':
      if (failRead) return { ok: false, status: 500, text: async () => JSON.stringify({ code: 500, message: '读状态同步失败' }) }
      data = null; break
    case '/group/message/findReadedUsers': data = [2001, '2115370982613516295']; break
    case '/group/message/history': data = [{ ...offlineMessage, id: '99', seqNo: '1', sendTime: 500, content: '历史消息' }]; break
    case '/group/message/send': data = { ...JSON.parse(options.body), id: nextId, seqNo: '6', sendId: selfId, sendTime: 2000 }; break
    default: throw new Error(`Unexpected request: ${url}`)
  }
  return { ok: true, status: 200, text: async () => JSON.stringify({ code: 200, data }) }
}

const server = await createServer({
  configFile: false, envFile: false,
  resolve: { alias: { '@': path.resolve('src') } },
  server: { middlewareMode: true, hmr: false },
  optimizeDeps: { noDiscovery: true, entries: [] },
  define: { 'import.meta.env.VITE_USE_MOCK': '"false"', 'import.meta.env.VITE_API_BASE_URL': '""' }
})
try {
  const { ImSocketClient } = await server.ssrLoadModule('/src/services/ws.ts')
  let callbacks
  ImSocketClient.prototype.connect = function () { callbacks = this.callbacks }
  const { useAppStore } = await server.ssrLoadModule('/src/stores/app.ts')
  const store = useAppStore(createPinia())
  assert.equal(await store.restoreSession(), true)
  assert.equal(store.messages[groupId][0].senderName, '群内昵称')
  assert.equal(store.conversations[0].unread, 1)
  assert.equal(calls.find((call) => call.url.pathname.endsWith('loadOfflineMessage') && call.url.pathname.startsWith('/group')).url.searchParams.get('minId'), '0')

  await store.refreshGroupOffline()
  assert.equal(store.messages[groupId].length, 1)
  assert.equal(store.conversations[0].unread, 1, 'Repeated offline data must not increment unread')
  assert.equal(calls.at(-1).url.searchParams.get('minId'), messageId)

  // LoginView.login and ImView.restoreSession both load the workspace.
  store.activeId = ''
  assert.equal(await store.restoreSession(), true)
  assert.equal(store.conversations[0].unread, 1, 'Reloading conversations must preserve unread counts from cached group messages')
  assert.equal(store.activeId, '', 'Restoring a session must not implicitly open and read a group')

  failRead = true
  await assert.rejects(store.markGroupRead(groupId, messageId), /读状态同步失败/)
  assert.equal(store.conversations[0].unread, 1)
  failRead = false
  await store.markGroupRead(groupId, messageId)
  const readCall = calls.at(-1)
  assert.equal(readCall.method, 'PUT')
  assert.equal(readCall.url.searchParams.get('groupId'), groupId)
  assert.equal(readCall.url.searchParams.get('messageId'), messageId)
  assert.equal(readCall.body, undefined)
  assert.equal(store.conversations[0].unread, 0)
  assert.equal(store.messages[groupId][0].status, 3)
  const callCount = calls.length
  await store.markGroupRead(groupId, messageId)
  assert.equal(calls.length, callCount, 'Already acknowledged positions should not be sent again')
  await store.refreshGroupOffline()
  assert.equal(store.messages[groupId][0].status, 3, 'Repeated offline data must preserve acknowledged read state')

  store.openConversation(groupId)
  await store.sendText('回执消息', true)
  const sent = store.messages[groupId].find((item) => item.id === nextId)
  assert.equal(sent.receipt, true)
  assert.equal(sent.seqNo, '6')
  const count = store.messages[groupId].length
  callbacks.onGroupMessage({ id: nextId, groupId, type: 12, readedCount: 2, receiptOk: true })
  assert.equal(sent.readedCount, 2)
  assert.equal(sent.receiptOk, true)
  callbacks.onGroupMessage({ groupId, type: 11, sendId: selfId })
  assert.equal(store.messages[groupId].length, count, 'Read and receipt events must not become message bubbles')
  callbacks.onGroupMessage({ ...offlineMessage, id: nextId, localId: sent.localId, sendId: selfId, content: '回执消息', sendTime: 2000 })
  assert.equal(store.messages[groupId].length, count, 'Socket echo must merge with the saved outgoing message')
  assert.equal(store.messages[groupId].find((item) => item.id === nextId).readedCount, 2, 'Socket echo must preserve newer receipt counts')

  const history = await store.loadGroupHistory({ groupId, minSeqNo: '1', maxSeqNo: '9223372036854775807' })
  assert.equal(history[0].seqNo, '1')
  assert.equal(calls.at(-1).method, 'POST')
  assert.equal(JSON.parse(calls.at(-1).body).groupId, groupId)
  assert.equal(store.conversations[0].lastMessage, '回执消息', 'History must not replace the latest conversation preview')
  assert.deepEqual(await store.findGroupReadedUsers(groupId, nextId), ['2001', '2115370982613516295'])
  assert.equal(calls.at(-1).url.searchParams.get('messageId'), nextId)
  assert.equal(calls.at(-1).method, 'GET')

  store.activeId = ''
  offlineBatch = [
    ...[0, 1, 2].map((index) => ({ ...offlineMessage, id: String(BigInt(nextId) + BigInt(index + 1)), seqNo: String(index + 7), sendTime: 3000 + index })),
    { ...offlineMessage, id: '2115370982613516300', status: 3 },
    { ...offlineMessage, id: '2115370982613516301', sendId: selfId },
    { ...offlineMessage, id: '2115370982613516302', status: 2 },
    { ...offlineMessage, id: '2115370982613516303', deleted: true },
    { ...offlineMessage, id: '2115370982613516304', type: 21 }
  ]
  await store.refreshGroupOffline()
  assert.equal(store.conversations[0].unread, 3, 'Count new incoming messages, excluding read, outgoing, recalled, deleted and tip messages')
  assert.equal(store.totalUnread, 3)
  await store.refreshGroupOffline()
  assert.equal(store.conversations[0].unread, 3, 'Repeated offline batches must preserve the exact unread count')
  offlineBatch = []
  assert.equal(await store.restoreSession(), true)
  await store.refreshGroups()
  assert.equal(store.conversations[0].unread, 3, 'Session and group list reloads must preserve counts even when incremental offline data is empty')
  assert.equal(store.activeId, '')
  store.openConversation(groupId)
  assert.equal(store.conversations[0].unread, 3, 'Opening a group must retain unread until the read request succeeds')
  await store.markGroupRead(groupId, '2115370982613516304')
  assert.equal(store.totalUnread, 0)

  document.visibilityState = 'hidden'
  callbacks.onGroupMessage({ ...offlineMessage, id: '2115370982613516305', sendTime: 4000 })
  assert.equal(store.totalUnread, 1, 'A group left open in a background tab must count incoming messages')
  callbacks.onGroupMessage({ groupId, type: 11, sendId: selfId })
  await store.refreshGroups()
  assert.equal(store.totalUnread, 0, 'Read notifications from another device must remain cleared after list refresh')
  document.visibilityState = 'visible'
  store.logout()
  console.log('PASS: group API contracts, unread counts across session/list reloads, offline deduplication, read retry, receipts, socket echo, history and ID handling')
} finally {
  await server.close()
}
